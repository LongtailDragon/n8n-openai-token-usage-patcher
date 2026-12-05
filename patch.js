'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const root = process.argv.includes('--test-root') && process.env.N8N_PATCH_ROOT
    ? process.env.N8N_PATCH_ROOT
    : '/usr/local/lib/node_modules/n8n/node_modules/.pnpm';
const mode = process.argv[2];
const version = JSON.parse(fs.readFileSync(path.join(root, '../../package.json'), 'utf8')).version;
if (version !== '3.4.1') throw new Error(`Unsupported n8n version: ${version}`);
const directories = fs.readdirSync(root);
const converters = directories.filter(name => name.startsWith('@langchain+openai@'));
const utilities = directories.filter(name => name.startsWith('@n8n+ai-utilities@'));
const workflows = directories.filter(name => name.startsWith('n8n-workflow@'));
const expression_runtimes = directories.filter(name => name.startsWith('@n8n+expression-runtime@'));
if (converters.length !== 2 || !converters.some(name => name.startsWith('@langchain+openai@1.4.1_')) || !converters.some(name => name.startsWith('@langchain+openai@1.4.4_')) || utilities.length !== 1 || workflows.length !== 1 || expression_runtimes.length !== 1) throw new Error('Unexpected package layout');
const metadata = `    const response_metadata = generation.message?.response_metadata;
    const usage_metadata = generation.message?.usage_metadata;

    if (
        response_metadata?.model_provider === 'openai' &&
        typeof response_metadata.id === 'string' &&
        response_metadata.id.startsWith('resp_')
    ) {
        picked.providerMetadata = {
            response_id: response_metadata.id,
            service_tier: response_metadata.service_tier,
            created_at: response_metadata.created_at,
            usage_metadata: usage_metadata,
            raw_usage: response_metadata.usage,
            tool_usage: response_metadata.tool_usage,

            tool_calls: Array.isArray(response_metadata.output)
                ? response_metadata.output
                    .filter(output_item => [
                        'web_search_call',
                        'file_search_call',
                        'code_interpreter_call',
                        'image_generation_call'
                    ].includes(output_item.type))
                    .map(output_item => ({
                        id: output_item.id,
                        type: output_item.type,
                        status: output_item.status,
                        container_id: output_item.container_id,
                        action_type: output_item.action?.type
                    }))
                : undefined,

            tool_configuration: Array.isArray(response_metadata.tools)
                ? response_metadata.tools
                    .filter(tool => [
                        'web_search',
                        'web_search_preview',
                        'file_search',
                        'code_interpreter',
                        'image_generation'
                    ].includes(tool.type))
                    .map(tool => ({
                        type: tool.type,
                        search_context_size: tool.search_context_size,
                        vector_store_ids: tool.vector_store_ids,
                        container: typeof tool.container === 'string'
                            ? tool.container
                            : tool.container
                                ? {
                                    type: tool.container.type,
                                    memory_limit: tool.container.memory_limit
                                }
                                : undefined,
                        model: tool.model,
                        quality: tool.quality,
                        size: tool.size
                    }))
                : undefined
        };
    }

    const model = extractRespondingModel(generation);`;
const usage_data = `                        if (property === 'usageData') {
                            return () => {
                                const usage_records = [];
                                const node_runs = that.runExecutionData?.resultData?.runData?.[nodeName];
                                if (!Array.isArray(node_runs)) return usage_records;
                                for (const [run_index, node_run] of node_runs.entries()) {
                                    const execution_status = node_run?.executionStatus ?? 'unknown';
                                    const source_node = node_run?.source?.[0]?.previousNode ?? null;
                                    const source_run_index = node_run?.source?.[0]?.previousNodeRun ?? null;
                                    let metadata_found = false;
                                    if (execution_status === 'success') {
                                        const output_branches = node_run?.data?.ai_languageModel ?? [];
                                        for (const output_branch of output_branches) {
                                            if (!Array.isArray(output_branch)) continue;
                                            for (const output_item of output_branch) {
                                                const generation_groups = output_item?.json?.response?.generations ?? [];
                                                for (const generation_group of generation_groups) {
                                                    if (!Array.isArray(generation_group)) continue;
                                                    for (const generation of generation_group) {
                                                        const provider_metadata = generation?.providerMetadata;
                                                        if (typeof provider_metadata?.response_id !== 'string' || !provider_metadata.response_id.startsWith('resp_')) continue;
                                                        metadata_found = true;
                                                        usage_records.push({ run_index, execution_status, source_node, source_run_index, model_name: generation.generationInfo?.model_name ?? null, metadata_found: true, providerMetadata: JSON.parse(JSON.stringify(provider_metadata)) });
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    if (!metadata_found) usage_records.push({ run_index, execution_status, source_node, source_run_index, model_name: null, metadata_found: false, providerMetadata: null });
                                }
                                return usage_records;
                            };
                        }
`;
const embedding_extraction = `                                    if (execution_status === 'success') {
                                        const embedding_branches = node_run?.data?.ai_embedding ?? [];
                                        for (const embedding_branch of embedding_branches) {
                                            if (!Array.isArray(embedding_branch)) { continue; }
                                            for (const embedding_item of embedding_branch) {
                                                const embedding_records = embedding_item?.json?.embedding_usage_records;
                                                if (!Array.isArray(embedding_records)) { continue; }
                                                for (const provider_metadata of embedding_records) {
                                                    if (provider_metadata?.model_provider !== 'openai') { continue; }
                                                    metadata_found = true;
                                                    usage_records.push({
                                                        run_index, execution_status, source_node, source_run_index,
                                                        model_name: provider_metadata.model_name ?? null,
                                                        metadata_found: true,
                                                        providerMetadata: JSON.parse(JSON.stringify(provider_metadata))
                                                    });
                                                }
                                            }
                                        }
                                    }
`;
// The manual deployment used braces around early exits and multiline formatting.
const manual_usage_data = usage_data
    .replace(/if \(([^\n]+)\) (return usage_records;|continue;)/g, 'if ($1) { $2 }')
    .replace('if (!metadata_found) usage_records.push({ run_index, execution_status, source_node, source_run_index, model_name: null, metadata_found: false, providerMetadata: null });', 'if (!metadata_found) { usage_records.push({ run_index, execution_status, source_node, source_run_index, model_name: null, metadata_found: false, providerMetadata: null }); }');
const full_usage_data = manual_usage_data.replace('                                    if (!metadata_found)', embedding_extraction + '                                    if (!metadata_found)');
// Match only known token sequences, allowing formatting differences outside quoted strings.
// Keep the existing exact anchors for minified runtime files.
const escape_regex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const token_pattern = value => {
    const tokens = value.match(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|[A-Za-z_$][\w$]*|\d+|[^\s]/g) ?? [];
    return new RegExp(tokens.map(escape_regex).join('\\s*'), 'g');
};
const entries = [];
const add_entry = (relative, replacements) => entries.push({ relative, replacements });
const embedding_context = `const embedding_usage_records = globalThis[\n    Symbol.for('n8n.openai.embedding.usage.storage')\n]?.getStore();\n\nreturn this.caller.call(async () => {`;
const embedding_response = `const embedding_response = await this.client.embeddings.create(request, requestOptions);\nif (Array.isArray(embedding_usage_records)) {\n    const raw_usage = embedding_response.usage;\n    embedding_usage_records.push({ request_id: embedding_response._request_id ?? null, model_name: embedding_response.model ?? request.model ?? null, model_provider: 'openai', received_at: Math.floor(Date.now() / 1000), input_count: Array.isArray(request.input) ? request.input.length : 1, usage_metadata: raw_usage ? { input_tokens: raw_usage.prompt_tokens ?? null, output_tokens: 0, total_tokens: raw_usage.total_tokens ?? null } : null, raw_usage: raw_usage ?? null });\n}\nreturn embedding_response;`;
for (const directory of converters) for (const filename of ['responses.cjs', 'responses.js']) add_entry(`${directory}/node_modules/@langchain/openai/dist/converters/${filename}`, [{ original: 'service_tier: response.service_tier,', patched: 'service_tier: response.service_tier,\n            usage: response.usage,\n            tool_usage: response.tool_usage,\n            tools: response.tools,' }]);
for (const directory of converters) for (const filename of ['embeddings.cjs', 'embeddings.js']) add_entry(`${directory}/node_modules/@langchain/openai/dist/${filename}`, [{ original: 'return this.caller.call(async () => {', patched: embedding_context, flexible: true }, { original: 'return await this.client.embeddings.create(request, requestOptions);', patched: embedding_response, flexible: true }]);
for (const format of ['cjs', 'esm']) add_entry(`${utilities[0]}/node_modules/@n8n/ai-utilities/dist/${format}/utils/extract-responding-model.js`, [{ original: 'const model = extractRespondingModel(generation);', patched: metadata.trimStart() }]);
for (const format of ['cjs', 'esm']) {
    const wrapper_original = 'function logWrapper(originalInstance, executeFunctions) {';
    const wrapper_patched = `${format === 'cjs' ? "const { AsyncLocalStorage } = require('node:async_hooks');" : "import { AsyncLocalStorage } from 'node:async_hooks';"}
const embedding_usage_storage_key = Symbol.for('n8n.openai.embedding.usage.storage');
const embedding_usage_storage = globalThis[embedding_usage_storage_key] ??= new AsyncLocalStorage();
${wrapper_original}`;
    const replacements = [{ original: wrapper_original, patched: wrapper_patched, flexible: true }];
    for (const [argument, event] of [['validatedDocuments', 'ai-document-embedded'], ['validatedQuery', 'ai-query-embedded']]) {
        const original = `const response = (await callMethodAsync.call(target, {
            executeFunctions, connectionType, currentNodeRunIndex: index,
            method: target[prop].bind(target), arguments: [${argument}],
        }));`;
        const patched = `const embedding_usage_records = [];
        const response = await embedding_usage_storage.run(embedding_usage_records,
            () => callMethodAsync.call(target, {
                executeFunctions, connectionType, currentNodeRunIndex: index,
                method: target[prop].bind(target), arguments: [${argument}],
            })
        );`;
        replacements.push({ original, patched, flexible: true });
        const output_anchor = `'${event}'); executeFunctions.addOutputData(connectionType, index, [[{ json: { response } }]]);`;
        replacements.push({ original: output_anchor, patched: `'${event}'); executeFunctions.addOutputData(connectionType, index, [[{ json: { response, embedding_usage_records } }]]);`, flexible: true });
    }
    add_entry(`${utilities[0]}/node_modules/@n8n/ai-utilities/dist/${format}/utils/log-wrapper.js`, replacements);
}
for (const format of ['cjs', 'esm']) {
    const context_anchor = "                        if (property === 'context') {\n                            return that.nodeContextGetter(nodeName);\n                        }";
    add_entry(`${workflows[0]}/node_modules/n8n-workflow/dist/${format}/workflow-data-proxy.js`, [
        { original: "                            'all',\n                            'context',\n                            'params',", patched: "                            'all',\n                            'usageData',\n                            'context',\n                            'params'," },
        { original: context_anchor, patched: full_usage_data + context_anchor, previous: [usage_data + context_anchor, manual_usage_data + context_anchor], flexible: true }
    ]);
}
for (const format of ['cjs', 'esm']) {
    const commonjs = format === 'cjs';
    const schema_original = commonjs ? 'exports.getNodeAllMessage = zod_1.z' : 'export const getNodeAllMessage = z';
    const schema_patched = (commonjs ? "exports.getNodeUsageDataMessage = zod_1.z\n    .object({\n        type: zod_1.z.literal('getNodeUsageData'),\n        nodeName: zod_1.z.string(),\n    })\n    .strict();\n" : "export const getNodeUsageDataMessage = z\n    .object({\n        type: z.literal('getNodeUsageData'),\n        nodeName: z.string(),\n    })\n    .strict();\n") + schema_original;
    const union_original = commonjs ? '    exports.getNodeAllMessage,' : '    getNodeAllMessage,';
    const union_patched = union_original + (commonjs ? '\n    exports.getNodeUsageDataMessage,' : '\n    getNodeUsageDataMessage,');
    add_entry(`${expression_runtimes[0]}/node_modules/@n8n/expression-runtime/dist/${format}/bridge/bridge-messages.js`, [{ original: schema_original, patched: schema_patched }, { original: union_original, patched: union_patched }]);
    add_entry(`${expression_runtimes[0]}/node_modules/@n8n/expression-runtime/dist/${format}/bridge/host-functions.js`, [{ original: "case 'getNodeAll':", patched: "case 'getNodeUsageData':\n            return resolveNode(resolver, msg.nodeName)?.usageData?.();\n        case 'getNodeAll':" }]);
    add_entry(`${expression_runtimes[0]}/node_modules/@n8n/expression-runtime/dist/${format}/runtime/context.js`, [{ original: "if (prop === 'pairedItem') {", patched: "if (prop === 'usageData') {\n                    return () => callHost({ type: 'getNodeUsageData', nodeName });\n                }\n                if (prop === 'pairedItem') {" }, { original: "prop === 'pairedItem' ||", patched: "prop === 'usageData' ||\n                    prop === 'pairedItem' ||" }]);
}
for (const filename of ['runtime.iife.js', 'runtime.esm.js']) add_entry(`${expression_runtimes[0]}/node_modules/@n8n/expression-runtime/dist/bundle/${filename}`, [{ original: 'N==="pairedItem"?q=>v("getNodePairedItem",q):', patched: 'N==="usageData"?()=>n({type:"getNodeUsageData",nodeName:d}):N==="pairedItem"?q=>v("getNodePairedItem",q):' }, { original: '||N==="pairedItem"||', patched: '||N==="usageData"||N==="pairedItem"||' }]);
const count = (source, value) => source.split(value).length - 1;
for (const entry of entries) {
    entry.filename = path.join(root, entry.relative);
    entry.before = fs.readFileSync(entry.filename, 'utf8');
    entry.after = entry.before;
    const states = [];
    for (const replacement of entry.replacements) {
        const variants = [replacement.patched, ...(replacement.previous ?? [])];
        const matches = variants.map(value => replacement.flexible
            ? [...entry.after.matchAll(token_pattern(value))].map(match => match[0])
            : Array(count(entry.after, value)).fill(value));
        if (matches.some(found => found.length > 1) || matches.filter(found => found.length).length > 1) throw new Error(`Ambiguous patch: ${entry.relative}`);
        if (matches[0].length === 1) {
            const remaining = entry.after.replace(matches[0][0], '');
            if (replacement.flexible ? token_pattern(replacement.original).test(remaining) : count(remaining, replacement.original) !== 0) throw new Error(`Duplicate original anchor: ${entry.relative}`);
            states.push('patched');
            continue;
        }
        const previous_index = matches.findIndex(found => found.length === 1);
        const original_matches = replacement.flexible
            ? [...entry.after.matchAll(token_pattern(replacement.original))].map(match => match[0])
            : Array(count(entry.after, replacement.original)).fill(replacement.original);
        if (original_matches.length !== 1) throw new Error(`Unrecognized or partial patch: ${entry.relative}`);
        if (previous_index > 0) {
            entry.after = entry.after.replace(matches[previous_index][0], replacement.patched.trimStart());
            states.push('upgrade');
        } else {
            if (replacement.previous && entry.after.includes("property === 'usageData'")) throw new Error(`Unrecognized accessor: ${entry.relative}`);
            entry.after = entry.after.replace(original_matches[0], replacement.flexible ? replacement.patched.trimStart() : replacement.patched);
            states.push('original');
        }
    }
    if (states.includes('original') && states.some(state => state !== 'original')) throw new Error(`Unrecognized or partial patch: ${entry.relative}`);
    entry.state = states.every(state => state === 'patched') ? 'patched' : states.includes('upgrade') ? 'upgrade' : 'original';
    const syntax_type = entry.relative.endsWith('.cjs') || entry.relative.includes('/dist/cjs/') || entry.relative.endsWith('runtime.iife.js') ? 'commonjs' : 'module';
    const syntax = spawnSync(process.execPath, ['--check', `--input-type=${syntax_type}`], { input: entry.after, encoding: 'utf8' });
    if (syntax.status !== 0) throw new Error(`Syntax check failed: ${entry.relative}\n${syntax.stderr}`);
    console.error(`${entry.state}: ${entry.relative}`);
}
if (entries.length !== 22) throw new Error(`Unexpected patch file count: ${entries.length}`);
const installation_state = entries.every(entry => entry.state === 'original')
    ? 'all-original'
    : entries.every(entry => entry.state === 'patched')
        ? 'all-patched'
        : 'partially-patched';
if (mode === 'status') {
    console.log(installation_state);
    process.exit(0);
}
if (mode === 'verify' && entries.some(entry => entry.state !== 'patched')) throw new Error('Patch not fully installed');
if (mode === 'check' || mode === 'verify') process.exit(0);
if (mode === 'backup') { fs.writeFileSync(1, JSON.stringify({ format_version: 2, version, entries: entries.map(entry => ({ relative: entry.relative, before: entry.before, after_hash: crypto.createHash('sha256').update(entry.after).digest('hex') })) })); process.exit(0); }
if (mode !== 'apply') throw new Error('Unknown mode');
const backup = JSON.parse(fs.readFileSync(0, 'utf8'));
if (backup.version !== version || !Array.isArray(backup.entries) || backup.entries.length !== entries.length) throw new Error('Backup mismatch');
for (const entry of entries) { const saved = backup.entries.find(saved_entry => saved_entry.relative === entry.relative); if (!saved || saved.before !== entry.before || saved.after_hash !== crypto.createHash('sha256').update(entry.after).digest('hex')) throw new Error('Source changed since backup'); }
const changed = [];
try { for (const entry of entries) { if (entry.state === 'patched') continue; changed.push(entry); fs.writeFileSync(entry.filename, entry.after); if (fs.readFileSync(entry.filename, 'utf8') !== entry.after) throw new Error('Write verification failed'); } }
catch (error) { for (const entry of changed) { try { fs.writeFileSync(entry.filename, entry.before); } catch (rollback_error) { console.error(`Automatic restore failed: ${entry.relative}: ${rollback_error.message}`); } } throw error; }
console.log(`Modified ${changed.length} files. Restart required if modified.`);
