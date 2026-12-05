'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

const repositoryRoot = path.resolve(__dirname, '..');
const patchScript = path.join(repositoryRoot, 'patch.js');
const rollbackScript = path.join(repositoryRoot, 'rollback.js');

function createFixture() {
    const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'n8n-patch-test-'));
    const n8nRoot = path.join(temporaryDirectory, 'n8n');
    const packageRoot = path.join(n8nRoot, 'node_modules', '.pnpm');
    fs.mkdirSync(packageRoot, { recursive: true });
    fs.writeFileSync(path.join(n8nRoot, 'package.json'), JSON.stringify({ version: '3.4.1' }));

    for (const version of ['1.4.1', '1.4.4']) {
        const converterDirectory = path.join(
            packageRoot,
            `@langchain+openai@${version}_test`,
            'node_modules',
            '@langchain',
            'openai',
            'dist',
            'converters'
        );
        fs.mkdirSync(converterDirectory, { recursive: true });
        for (const filename of ['responses.cjs', 'responses.js']) {
            fs.writeFileSync(
                path.join(converterDirectory, filename),
                'const response = {};\nconst result = { service_tier: response.service_tier, };\n'
            );
        }
        const embeddingDirectory = path.join(packageRoot, `@langchain+openai@${version}_test`, 'node_modules', '@langchain', 'openai', 'dist');
        for (const filename of ['embeddings.cjs', 'embeddings.js']) {
            fs.writeFileSync(path.join(embeddingDirectory, filename), `async function embed(request, requestOptions) {
    return this.caller.call(async () => {
        return await this.client.embeddings.create(request, requestOptions);
    });
}
`);
        }
    }

    for (const format of ['cjs', 'esm']) {
        const utilityDirectory = path.join(
            packageRoot,
            '@n8n+ai-utilities@test',
            'node_modules',
            '@n8n',
            'ai-utilities',
            'dist',
            format,
            'utils'
        );
        fs.mkdirSync(utilityDirectory, { recursive: true });
        fs.writeFileSync(
            path.join(utilityDirectory, 'extract-responding-model.js'),
            'const model = extractRespondingModel(generation);\n'
        );
        fs.writeFileSync(path.join(utilityDirectory, 'log-wrapper.js'), `function logWrapper(originalInstance, executeFunctions) {
    return {
        embedDocuments: async (validatedDocuments) => {
            const response = (await callMethodAsync.call(target, {
                executeFunctions, connectionType, currentNodeRunIndex: index,
                method: target[prop].bind(target), arguments: [validatedDocuments],
            }));
            logAiEvent(executeFunctions, 'ai-document-embedded');
            executeFunctions.addOutputData(connectionType, index, [[{ json: { response } }]]);
            return response;
        },
        embedQuery: async (validatedQuery) => {
            const response = (await callMethodAsync.call(target, {
                executeFunctions, connectionType, currentNodeRunIndex: index,
                method: target[prop].bind(target), arguments: [validatedQuery],
            }));
            logAiEvent(executeFunctions, 'ai-query-embedded');
            executeFunctions.addOutputData(connectionType, index, [[{ json: { response } }]]);
            return response;
        }
    };
}
`);
    }

    const workflowDirectory = path.join(packageRoot, 'n8n-workflow@test', 'node_modules', 'n8n-workflow', 'dist');
    for (const format of ['cjs', 'esm']) {
        const directory = path.join(workflowDirectory, format);
        fs.mkdirSync(directory, { recursive: true });
        fs.writeFileSync(path.join(directory, 'workflow-data-proxy.js'), `function proxy(property) {
    const that = { nodeContextGetter: () => ({}) };
    const nodeName = 'OpenAI Chat Model';
                        const ownKeys = () => [
                            'all',
                            'context',
                            'params',
                        ];
                        if (property === 'context') {
                            return that.nodeContextGetter(nodeName);
                        }
}
`);
    }

    const expressionDirectory = path.join(packageRoot, '@n8n+expression-runtime@test', 'node_modules', '@n8n', 'expression-runtime', 'dist');
    for (const format of ['cjs', 'esm']) {
        const directory = path.join(expressionDirectory, format);
        fs.mkdirSync(path.join(directory, 'bridge'), { recursive: true });
        fs.mkdirSync(path.join(directory, 'runtime'), { recursive: true });
        const schemaPrefix = format === 'cjs' ? 'exports.getNodeAllMessage = zod_1.z;' : 'export const getNodeAllMessage = z;';
        const schemaEntry = format === 'cjs' ? 'exports.getNodeAllMessage,' : 'getNodeAllMessage,';
        fs.writeFileSync(path.join(directory, 'bridge', 'bridge-messages.js'), `${schemaPrefix}\nconst messages = [\n    ${schemaEntry}\n];\n`);
        fs.writeFileSync(path.join(directory, 'bridge', 'host-functions.js'), `function host_functions(msg, resolver) {\n    switch (msg.type) {\n        case 'getNodeAll':\n            return null;\n    }\n}\n`);
        fs.writeFileSync(path.join(directory, 'runtime', 'context.js'), `function context(prop) {\n    if (prop === 'pairedItem') {\n        return null;\n    }\n    return prop === 'pairedItem' || false;\n}\n`);
    }
    const bundleDirectory = path.join(expressionDirectory, 'bundle');
    fs.mkdirSync(bundleDirectory, { recursive: true });
    for (const filename of ['runtime.iife.js', 'runtime.esm.js']) {
        fs.writeFileSync(path.join(bundleDirectory, filename), `function get_value(N) { return N==="pairedItem"?q=>v("getNodePairedItem",q):null; }\nfunction has_value(N) { return false||N==="pairedItem"||false; }\n`);
    }

    return { packageRoot, temporaryDirectory };
}

function run(script, mode, packageRoot, input) {
    return spawnSync(process.execPath, [script, mode, '--test-root'], {
        encoding: 'utf8',
        env: { ...process.env, N8N_PATCH_ROOT: packageRoot },
        input
    });
}

function runRollbackWithFaults(packageRoot, input, faultConfig) {
    const preload = path.join(path.dirname(packageRoot), 'rollback-faults.js');
    fs.writeFileSync(preload, `'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const config = JSON.parse(process.env.N8N_ROLLBACK_FAULTS);
const hash = source => crypto.createHash('sha256').update(source).digest('hex');
const originalWrite = fs.writeFileSync;
const originalRead = fs.readFileSync;
const recoveryWrites = new Set();
fs.writeFileSync = (filename, data, ...arguments_) => {
    const resolved = path.resolve(String(filename));
    const source = typeof data === 'string' ? data : data.toString();
    const sourceHash = hash(source);
    if (config.rollbackFailures[resolved] && config.originalHashes[resolved] === sourceHash) {
        if (config.rollbackFailures[resolved] === 'partial-throw') originalWrite(filename, source.slice(0, Math.max(1, Math.floor(source.length / 2))), ...arguments_);
        throw new Error('Injected rollback write failure: ' + resolved);
    }
    if (config.recoveryWriteFailures.includes(resolved) && config.currentHashes[resolved] === sourceHash) {
        throw new Error('Injected recovery write failure: ' + resolved);
    }
    const result = originalWrite(filename, data, ...arguments_);
    if (config.currentHashes[resolved] === sourceHash) recoveryWrites.add(resolved);
    return result;
};
fs.readFileSync = (filename, ...arguments_) => {
    const resolved = path.resolve(String(filename));
    if (recoveryWrites.has(resolved) && config.corruptRecoveryReads.includes(resolved)) {
        recoveryWrites.delete(resolved);
        return 'corrupted recovery read-back';
    }
    return originalRead(filename, ...arguments_);
};
`);
    return spawnSync(process.execPath, ['--require', preload, rollbackScript, '', '--test-root'], {
        encoding: 'utf8',
        env: {
            ...process.env,
            N8N_PATCH_ROOT: packageRoot,
            N8N_ROLLBACK_FAULTS: JSON.stringify(faultConfig)
        },
        input
    });
}

function rollbackFaultConfig(packageRoot, manifest, options = {}) {
    const originalHashes = {};
    const currentHashes = {};
    const currentSources = new Map();
    for (const entry of manifest.entries) {
        const filename = path.resolve(path.join(packageRoot, entry.relative));
        const currentSource = fs.readFileSync(filename, 'utf8');
        originalHashes[filename] = crypto.createHash('sha256').update(entry.before).digest('hex');
        currentHashes[filename] = crypto.createHash('sha256').update(currentSource).digest('hex');
        currentSources.set(entry.relative, currentSource);
    }
    return {
        originalHashes,
        currentHashes,
        currentSources,
        rollbackFailures: options.rollbackFailures ?? {},
        recoveryWriteFailures: options.recoveryWriteFailures ?? [],
        corruptRecoveryReads: options.corruptRecoveryReads ?? []
    };
}

test('patch and rollback restore a supported n8n package tree', () => {
    const fixture = createFixture();
    try {
        const check = run(patchScript, 'check', fixture.packageRoot);
        assert.equal(check.status, 0, check.stderr);

        const backup = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(backup.status, 0, backup.stderr);

        const apply = run(patchScript, 'apply', fixture.packageRoot, backup.stdout);
        assert.equal(apply.status, 0, apply.stderr);
        assert.match(apply.stdout, /Modified 22 files/);

        const verifyPatched = run(patchScript, 'verify', fixture.packageRoot);
        assert.equal(verifyPatched.status, 0, verifyPatched.stderr);

        const rollback = run(rollbackScript, '', fixture.packageRoot, backup.stdout);
        assert.equal(rollback.status, 0, rollback.stderr);

        const verifyRestored = run(patchScript, 'verify', fixture.packageRoot);
        assert.notEqual(verifyRestored.status, 0);
        assert.match(verifyRestored.stderr, /Patch not fully installed/);
    } finally {
        fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true });
    }
});

test('status classifies all-original, all-patched, and partially patched trees', () => {
    const fixture = createFixture();
    try {
        const original = run(patchScript, 'status', fixture.packageRoot);
        assert.equal(original.status, 0, original.stderr);
        assert.equal(original.stdout, 'all-original\n');

        const backup = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(backup.status, 0, backup.stderr);
        assert.equal(run(patchScript, 'apply', fixture.packageRoot, backup.stdout).status, 0);

        const patched = run(patchScript, 'status', fixture.packageRoot);
        assert.equal(patched.status, 0, patched.stderr);
        assert.equal(patched.stdout, 'all-patched\n');

        const changedEntry = JSON.parse(backup.stdout).entries[0];
        fs.writeFileSync(path.join(fixture.packageRoot, changedEntry.relative), changedEntry.before);
        const partial = run(patchScript, 'status', fixture.packageRoot);
        assert.equal(partial.status, 0, partial.stderr);
        assert.equal(partial.stdout, 'partially-patched\n');
    } finally {
        fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true });
    }
});

test('rollback rejects a backup that does not match the patched files', () => {
    const fixture = createFixture();
    try {
        const backup = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(backup.status, 0, backup.stderr);

        const apply = run(patchScript, 'apply', fixture.packageRoot, backup.stdout);
        assert.equal(apply.status, 0, apply.stderr);

        const tamperedBackup = JSON.parse(backup.stdout);
        tamperedBackup.entries[0].after_hash = '0'.repeat(64);
        const rollback = run(
            rollbackScript,
            '',
            fixture.packageRoot,
            JSON.stringify(tamperedBackup)
        );

        assert.notEqual(rollback.status, 0);
        assert.match(rollback.stderr, /Source changed since patching/);
    } finally {
        fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true });
    }
});

test('rollback verifies successful compensating recovery after a rollback write failure', () => {
    const fixture = createFixture();
    try {
        const backup = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(backup.status, 0, backup.stderr);
        assert.equal(run(patchScript, 'apply', fixture.packageRoot, backup.stdout).status, 0);

        const manifest = JSON.parse(backup.stdout);
        const failedFilename = path.resolve(path.join(fixture.packageRoot, manifest.entries[2].relative));
        const faults = rollbackFaultConfig(fixture.packageRoot, manifest, {
            rollbackFailures: { [failedFilename]: 'throw' }
        });
        const rollback = runRollbackWithFaults(fixture.packageRoot, backup.stdout, faults);

        assert.notEqual(rollback.status, 0);
        assert.match(rollback.stderr, /Injected rollback write failure/);
        assert.match(rollback.stderr, /Rollback failed; all affected files were successfully recovered and verified\./);
        for (const [relative, source] of faults.currentSources) {
            assert.equal(fs.readFileSync(path.join(fixture.packageRoot, relative), 'utf8'), source);
        }
    } finally {
        fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true });
    }
});

test('rollback recovers a target after its rollback write partially modifies it', () => {
    const fixture = createFixture();
    try {
        const backup = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(backup.status, 0, backup.stderr);
        assert.equal(run(patchScript, 'apply', fixture.packageRoot, backup.stdout).status, 0);

        const manifest = JSON.parse(backup.stdout);
        const failedFilename = path.resolve(path.join(fixture.packageRoot, manifest.entries[2].relative));
        const faults = rollbackFaultConfig(fixture.packageRoot, manifest, {
            rollbackFailures: { [failedFilename]: 'partial-throw' }
        });
        const rollback = runRollbackWithFaults(fixture.packageRoot, backup.stdout, faults);

        assert.notEqual(rollback.status, 0);
        assert.match(rollback.stderr, /Rollback failed; all affected files were successfully recovered and verified\./);
        for (const [relative, source] of faults.currentSources) {
            assert.equal(fs.readFileSync(path.join(fixture.packageRoot, relative), 'utf8'), source);
        }
    } finally {
        fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true });
    }
});

test('rollback continues recovery after a compensating recovery write failure', () => {
    const fixture = createFixture();
    try {
        const backup = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(backup.status, 0, backup.stderr);
        assert.equal(run(patchScript, 'apply', fixture.packageRoot, backup.stdout).status, 0);

        const manifest = JSON.parse(backup.stdout);
        const failedFilename = path.resolve(path.join(fixture.packageRoot, manifest.entries[2].relative));
        const unrecoveredFilename = path.resolve(path.join(fixture.packageRoot, manifest.entries[0].relative));
        const faults = rollbackFaultConfig(fixture.packageRoot, manifest, {
            rollbackFailures: { [failedFilename]: 'partial-throw' },
            recoveryWriteFailures: [unrecoveredFilename]
        });
        const rollback = runRollbackWithFaults(fixture.packageRoot, backup.stdout, faults);

        assert.notEqual(rollback.status, 0);
        assert.match(rollback.stderr, new RegExp(`Compensating recovery failed: ${manifest.entries[0].relative.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: Injected recovery write failure`));
        assert.match(rollback.stderr, /Rollback failed; one or more affected files could not be recovered or verified\./);
        for (const entry of manifest.entries.slice(1, 3)) {
            assert.equal(fs.readFileSync(path.join(fixture.packageRoot, entry.relative), 'utf8'), faults.currentSources.get(entry.relative));
        }
    } finally {
        fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true });
    }
});

test('rollback reports a compensating recovery read-back verification failure', () => {
    const fixture = createFixture();
    try {
        const backup = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(backup.status, 0, backup.stderr);
        assert.equal(run(patchScript, 'apply', fixture.packageRoot, backup.stdout).status, 0);

        const manifest = JSON.parse(backup.stdout);
        const failedFilename = path.resolve(path.join(fixture.packageRoot, manifest.entries[2].relative));
        const verificationFailureFilename = path.resolve(path.join(fixture.packageRoot, manifest.entries[0].relative));
        const faults = rollbackFaultConfig(fixture.packageRoot, manifest, {
            rollbackFailures: { [failedFilename]: 'partial-throw' },
            corruptRecoveryReads: [verificationFailureFilename]
        });
        const rollback = runRollbackWithFaults(fixture.packageRoot, backup.stdout, faults);

        assert.notEqual(rollback.status, 0);
        assert.match(rollback.stderr, new RegExp(`Compensating recovery failed: ${manifest.entries[0].relative.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: Recovery verification failed`));
        assert.match(rollback.stderr, /Rollback failed; one or more affected files could not be recovered or verified\./);
        for (const entry of manifest.entries.slice(1, 3)) {
            assert.equal(fs.readFileSync(path.join(fixture.packageRoot, entry.relative), 'utf8'), faults.currentSources.get(entry.relative));
        }
    } finally {
        fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true });
    }
});

test('rollback rejects an unsupported installed version without modifying patched sources', () => {
    const fixture = createFixture();
    try {
        const backup = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(backup.status, 0, backup.stderr);
        assert.equal(run(patchScript, 'apply', fixture.packageRoot, backup.stdout).status, 0);

        const manifest = JSON.parse(backup.stdout);
        const packageJson = path.join(fixture.packageRoot, '..', '..', 'package.json');
        fs.writeFileSync(packageJson, JSON.stringify({ version: '3.5.0' }));
        manifest.version = '3.5.0';
        const patchedSources = new Map(manifest.entries.map(entry => [
            entry.relative,
            fs.readFileSync(path.join(fixture.packageRoot, entry.relative), 'utf8')
        ]));

        const rollback = run(rollbackScript, '', fixture.packageRoot, JSON.stringify(manifest));
        assert.notEqual(rollback.status, 0);
        assert.match(rollback.stderr, /Unsupported n8n version: 3\.5\.0/);
        for (const [relative, source] of patchedSources) {
            assert.equal(fs.readFileSync(path.join(fixture.packageRoot, relative), 'utf8'), source);
        }
    } finally {
        fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true });
    }
});

test('rollback rejects an unreadable installed version without modifying patched sources', () => {
    const fixture = createFixture();
    try {
        const backup = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(backup.status, 0, backup.stderr);
        assert.equal(run(patchScript, 'apply', fixture.packageRoot, backup.stdout).status, 0);

        const manifest = JSON.parse(backup.stdout);
        const packageJson = path.join(fixture.packageRoot, '..', '..', 'package.json');
        const patchedSources = new Map(manifest.entries.map(entry => [
            entry.relative,
            fs.readFileSync(path.join(fixture.packageRoot, entry.relative), 'utf8')
        ]));
        fs.rmSync(packageJson);

        const rollback = run(rollbackScript, '', fixture.packageRoot, backup.stdout);
        assert.notEqual(rollback.status, 0);
        assert.match(rollback.stderr, /Unable to determine installed n8n version/);
        for (const [relative, source] of patchedSources) {
            assert.equal(fs.readFileSync(path.join(fixture.packageRoot, relative), 'utf8'), source);
        }
    } finally {
        fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true });
    }
});


test('idempotency and migration rollback preserve exact previous source', () => {
    const fixture = createFixture();
    try {
        const initial = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(initial.status, 0, initial.stderr);
        assert.equal(run(patchScript, 'apply', fixture.packageRoot, initial.stdout).status, 0);
        const repeat = run(patchScript, 'backup', fixture.packageRoot);
        const repeated = run(patchScript, 'apply', fixture.packageRoot, repeat.stdout);
        assert.equal(repeated.status, 0, repeated.stderr);
        assert.match(repeated.stdout, /Modified 0 files/);
        const original_entries = JSON.parse(initial.stdout).entries;
        for (const entry of original_entries) {
            const filename = path.join(fixture.packageRoot, entry.relative);
            if (/embeddings\.(cjs|js)$|log-wrapper\.js$/.test(entry.relative)) {
                fs.writeFileSync(filename, entry.before);
            } else if (entry.relative.endsWith('workflow-data-proxy.js')) {
                const source = fs.readFileSync(filename, 'utf8');
                const start = source.lastIndexOf("if (execution_status === 'success')");
                const end = source.indexOf('if (!metadata_found)', start);
                assert.ok(start >= 0 && end > start);
                fs.writeFileSync(filename, source.slice(0, start) + source.slice(end));
            }
        }
        const upgrade = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(upgrade.status, 0, upgrade.stderr);
        const applied = run(patchScript, 'apply', fixture.packageRoot, upgrade.stdout);
        assert.equal(applied.status, 0, applied.stderr);
        assert.match(applied.stdout, /Modified 8 files/);
        assert.equal(run(patchScript, 'verify', fixture.packageRoot).status, 0);
        const restored = run(rollbackScript, '', fixture.packageRoot, upgrade.stdout);
        assert.equal(restored.status, 0, restored.stderr);
        for (const entry of JSON.parse(upgrade.stdout).entries) {
            assert.equal(fs.readFileSync(path.join(fixture.packageRoot, entry.relative), 'utf8'), entry.before);
        }
        const previous_manifest = { format_version: 2, version: '3.4.1', entries: original_entries.filter(entry => !/embeddings\.(cjs|js)$|log-wrapper\.js$/.test(entry.relative)).map(entry => ({ ...entry, after_hash: require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(fixture.packageRoot, entry.relative))).digest('hex') })) };
        assert.equal(previous_manifest.entries.length, 16);
        assert.equal(run(rollbackScript, '', fixture.packageRoot, JSON.stringify(previous_manifest)).status, 0);
        for (const entry of original_entries) assert.equal(fs.readFileSync(path.join(fixture.packageRoot, entry.relative), 'utf8'), entry.before);
    } finally { fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true }); }
});

test('rejects unknown accessor without modifying source', () => {
    const fixture = createFixture();
    try {
        const backup = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(backup.status, 0, backup.stderr);
        const entry = JSON.parse(backup.stdout).entries.find(entry => entry.relative.endsWith('workflow-data-proxy.js'));
        const filename = path.join(fixture.packageRoot, entry.relative);
        const changed = entry.before.replace("if (property === 'context')", "if (property === 'usageData') { return () => []; }\n                        if (property === 'context')");
        fs.writeFileSync(filename, changed);
        const result = run(patchScript, 'check', fixture.packageRoot);
        assert.notEqual(result.status, 0);
        assert.equal(fs.readFileSync(filename, 'utf8'), changed);
    } finally { fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true }); }
});

test('legacy six-file migration and rollback manifest', () => {
    const fixture = createFixture();
    try {
        const initial = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(initial.status, 0, initial.stderr);
        assert.equal(run(patchScript, 'apply', fixture.packageRoot, initial.stdout).status, 0);
        const manifest = JSON.parse(initial.stdout);
        const legacy_entries = manifest.entries.filter(entry => /converters\/responses\.|extract-responding-model\.js$/.test(entry.relative));
        assert.equal(legacy_entries.length, 6);
        for (const entry of manifest.entries.filter(entry => !legacy_entries.includes(entry))) {
            fs.writeFileSync(path.join(fixture.packageRoot, entry.relative), entry.before);
        }
        const upgrade = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(upgrade.status, 0, upgrade.stderr);
        const applied = run(patchScript, 'apply', fixture.packageRoot, upgrade.stdout);
        assert.equal(applied.status, 0, applied.stderr);
        assert.match(applied.stdout, /Modified 16 files/);
        assert.equal(run(rollbackScript, '', fixture.packageRoot, upgrade.stdout).status, 0);
        const legacy = run(rollbackScript, '', fixture.packageRoot, JSON.stringify({ version: manifest.version, entries: legacy_entries }));
        assert.equal(legacy.status, 0, legacy.stderr);
        for (const entry of manifest.entries) assert.equal(fs.readFileSync(path.join(fixture.packageRoot, entry.relative), 'utf8'), entry.before);
    } finally { fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true }); }
});

test('patched embedding capture preserves non-enumerable ID and isolates queued requests', async () => {
    const fixture = createFixture();
    try {
        const backup = run(patchScript, 'backup', fixture.packageRoot);
        assert.equal(backup.status, 0, backup.stderr);
        assert.equal(run(patchScript, 'apply', fixture.packageRoot, backup.stdout).status, 0);
        const entry = JSON.parse(backup.stdout).entries.find(entry => entry.relative.endsWith('/embeddings.cjs'));
        const source = fs.readFileSync(path.join(fixture.packageRoot, entry.relative), 'utf8');
        const storage_key = Symbol.for('n8n.openai.embedding.usage.storage');
        const storage = new (require('node:async_hooks').AsyncLocalStorage)();
        const context = { globalThis: { [storage_key]: storage } };
        const embed = require('node:vm').runInNewContext(source + '\nembed;', context);
        const queue = [];
        const target = {
            caller: { call: callback => new Promise(resolve => queue.push(async () => resolve(await callback()))) },
            client: { embeddings: { create: async request => {
                const response = { model: 'text-embedding-3-small', usage: { prompt_tokens: request.input.length, total_tokens: request.input.length }, data: [{ embedding: [1, 2] }] };
                Object.defineProperty(response, '_request_id', { value: 'req_' + request.input });
                return response;
            } } }
        };
        const first = [], second = [];
        const first_request = storage.run(first, () => embed.call(target, { input: 'a' }, {}));
        const second_request = storage.run(second, () => embed.call(target, { input: 'bbb' }, {}));
        await queue[1](); await queue[0]();
        const responses = await Promise.all([first_request, second_request]);
        assert.equal(first.length, 1); assert.equal(second.length, 1);
        assert.equal(first[0].request_id, 'req_a'); assert.equal(second[0].request_id, 'req_bbb');
        assert.equal(first[0].usage_metadata.total_tokens, 1); assert.equal(second[0].usage_metadata.total_tokens, 3);
        assert.deepEqual(responses[0].data[0].embedding, [1, 2]);
        assert.equal(storage.getStore(), undefined);
    } finally { fs.rmSync(fixture.temporaryDirectory, { recursive: true, force: true }); }
});
