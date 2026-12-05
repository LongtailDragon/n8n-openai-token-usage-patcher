'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const package_root = process.argv.includes('--test-root') && process.env.N8N_PATCH_ROOT
    ? process.env.N8N_PATCH_ROOT
    : '/usr/local/lib/node_modules/n8n/node_modules/.pnpm';

let installed_version;
try {
    installed_version = JSON.parse(
        fs.readFileSync(
            path.join(package_root, '../../package.json'),
            'utf8'
        )
    ).version;
} catch {
    throw new Error('Unable to determine installed n8n version');
}

if (installed_version !== '3.4.1') {
    throw new Error(`Unsupported n8n version: ${installed_version}`);
}

const backup = JSON.parse(fs.readFileSync(0, 'utf8'));

if (backup.version !== installed_version) {
    throw new Error(
        `Version mismatch: backup=${backup.version}, ` +
        `installed=${installed_version}`
    );
}

const package_directories = fs.readdirSync(package_root);
const converters = package_directories.filter(directory => directory.startsWith('@langchain+openai@'));
const utilities = package_directories.filter(directory => directory.startsWith('@n8n+ai-utilities@'));
const workflows = package_directories.filter(directory => directory.startsWith('n8n-workflow@'));
const expression_runtimes = package_directories.filter(directory => directory.startsWith('@n8n+expression-runtime@'));
if (converters.length !== 2 || !converters.some(directory => directory.startsWith('@langchain+openai@1.4.1_')) || !converters.some(directory => directory.startsWith('@langchain+openai@1.4.4_')) || utilities.length !== 1 || workflows.length !== 1 || expression_runtimes.length !== 1) throw new Error('Unexpected package layout');
const legacy_paths = [];
for (const directory of converters) for (const filename of ['responses.cjs', 'responses.js']) legacy_paths.push(`${directory}/node_modules/@langchain/openai/dist/converters/${filename}`);
for (const format of ['cjs', 'esm']) legacy_paths.push(`${utilities[0]}/node_modules/@n8n/ai-utilities/dist/${format}/utils/extract-responding-model.js`);
const expected_paths = [...legacy_paths];
for (const format of ['cjs', 'esm']) {
    expected_paths.push(`${workflows[0]}/node_modules/n8n-workflow/dist/${format}/workflow-data-proxy.js`);
    expected_paths.push(`${expression_runtimes[0]}/node_modules/@n8n/expression-runtime/dist/${format}/bridge/bridge-messages.js`);
    expected_paths.push(`${expression_runtimes[0]}/node_modules/@n8n/expression-runtime/dist/${format}/bridge/host-functions.js`);
    expected_paths.push(`${expression_runtimes[0]}/node_modules/@n8n/expression-runtime/dist/${format}/runtime/context.js`);
}
for (const filename of ['runtime.iife.js', 'runtime.esm.js']) expected_paths.push(`${expression_runtimes[0]}/node_modules/@n8n/expression-runtime/dist/bundle/${filename}`);
const full_paths = [...expected_paths];
for (const directory of converters) for (const filename of ['embeddings.cjs', 'embeddings.js']) full_paths.push(`${directory}/node_modules/@langchain/openai/dist/${filename}`);
for (const format of ['cjs', 'esm']) full_paths.push(`${utilities[0]}/node_modules/@n8n/ai-utilities/dist/${format}/utils/log-wrapper.js`);
if (backup.format_version !== undefined && backup.format_version !== 2) throw new Error('Unsupported backup format');
const allowed_paths = [legacy_paths, expected_paths, full_paths].find(paths => paths.length === backup.entries?.length);
if (!Array.isArray(backup.entries) || !allowed_paths) throw new Error('Invalid backup manifest');

const seen_paths = new Set();
const restore_entries = [];

for (const entry of backup.entries) {
    if (
        typeof entry.relative !== 'string' ||
        typeof entry.before !== 'string' ||
        typeof entry.after_hash !== 'string' ||
        !allowed_paths.includes(entry.relative) ||
        seen_paths.has(entry.relative)
    ) {
        throw new Error('Invalid or duplicate backup entry');
    }

    seen_paths.add(entry.relative);

    const filename = path.join(
        package_root,
        entry.relative
    );

    const current_source = fs.readFileSync(filename, 'utf8');

    const current_hash = crypto.createHash('sha256')
        .update(current_source)
        .digest('hex');

    if (current_source === entry.before) {
        console.log(`Already restored: ${entry.relative}`);
        continue;
    }

    if (current_hash !== entry.after_hash) {
        throw new Error(
            `Source changed since patching: ${entry.relative}`
        );
    }

    restore_entries.push({
        filename,
        relative: entry.relative,
        original_source: entry.before,
        current_source,
        current_hash
    });
}

if (seen_paths.size !== allowed_paths.length || allowed_paths.some(expected_path => !seen_paths.has(expected_path))) {
    throw new Error('Backup is missing expected source files');
}

const restored_entries = [];

try {
    for (const entry of restore_entries) {
        restored_entries.push(entry);

        fs.writeFileSync(
            entry.filename,
            entry.original_source
        );

        if (
            fs.readFileSync(entry.filename, 'utf8') !==
            entry.original_source
        ) {
            throw new Error(
                `Restore verification failed: ${entry.relative}`
            );
        }

        console.log(`Restored: ${entry.relative}`);
    }
} catch (error) {
    const recovery_failures = [];
    for (const entry of restored_entries) {
        try {
            fs.writeFileSync(
                entry.filename,
                entry.current_source
            );
            const recovered_hash = crypto.createHash('sha256')
                .update(fs.readFileSync(entry.filename, 'utf8'))
                .digest('hex');
            if (recovered_hash !== entry.current_hash) {
                throw new Error('Recovery verification failed');
            }
        } catch (recovery_error) {
            recovery_failures.push({ entry, recovery_error });
            console.error(`Compensating recovery failed: ${entry.relative}: ${recovery_error.message}`);
        }
    }

    if (recovery_failures.length === 0) {
        console.error('Rollback failed; all affected files were successfully recovered and verified.');
    } else {
        console.error('Rollback failed; one or more affected files could not be recovered or verified.');
    }

    throw error;
}

console.log(
    `Rollback complete: ${restored_entries.length} files restored.`
);

if (restored_entries.length > 0) {
    console.log('Restart n8n to activate restored source files.');
}
