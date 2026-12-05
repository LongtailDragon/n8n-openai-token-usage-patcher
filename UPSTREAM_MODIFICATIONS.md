# Upstream modification notice

## Purpose

This project is a standalone installer/patcher for a user-supplied n8n installation. Its original implementation code locates known package layouts, validates version and patch state, creates protected backups, applies changes, verifies recognized patch anchors and syntax, and supports rollback.

At runtime it modifies selected installed upstream files to preserve OpenAI Responses and Embeddings usage metadata in execution data and expose the preserved records through the backend `usageData()` accessor. It does not distribute complete upstream files in this repository.

## Affected upstream components and target files

| Component | Version | Target files | General modification purpose |
| --- | --- | --- | --- |
| `@langchain/openai` | `1.4.1`, `1.4.4` | `dist/converters/responses.cjs`, `dist/converters/responses.js`, `dist/embeddings.cjs`, `dist/embeddings.js` | Preserve Responses metadata and collect embedding usage records. |
| `@n8n/ai-utilities` | `1.4.1` | `dist/cjs/utils/extract-responding-model.js`, `dist/esm/utils/extract-responding-model.js`, `dist/cjs/utils/log-wrapper.js`, `dist/esm/utils/log-wrapper.js` | Attach provider metadata to generations and carry embedding records through wrapper output. |
| `n8n-workflow` | `3.4.1` | `dist/cjs/workflow-data-proxy.js`, `dist/esm/workflow-data-proxy.js` | Expose recorded usage data to downstream backend workflow expressions. |
| `@n8n/expression-runtime` | `1.4.1` | CJS/ESM bridge message, host-function, and runtime-context files; `dist/bundle/runtime.iife.js`; `dist/bundle/runtime.esm.js` | Add the strict backend bridge message and expression accessor required for `usageData()`. |

The patcher deliberately rejects unsupported n8n versions and unexpected package layouts. It does not target `.ee` paths.

## Upstream-derived anchors and context

`patch.js` contains original patcher logic plus limited upstream-facing material needed for matching:

- Literal original anchors and replacement context for the component target files: `patch.js:152-197`.
- Flexible token matching and validation logic for those anchors: `patch.js:141-147`, `patch.js:198-235`.
- Original injected metadata, embedding, and accessor implementation code: `patch.js:18-140`, `patch.js:150-197`.
- Target-path validation and rollback orchestration are original project code: `rollback.js` and `patch.sh`.

The test fixtures in `tests/patcher.test.js` are synthetic minimal source shapes used to exercise matching and rollback behavior; they are not complete upstream file copies. The shell tests mock Docker command paths and backup-directory behavior.

## Backup handling

The installer generates backups containing complete pre-patch installed source files. These backups are runtime artifacts, not repository content. They are ignored by `.gitignore` and must not be committed, attached to public issues, or otherwise publicly distributed.

## Licensing and independence

The component license inventory and verbatim license texts are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [LICENSES](LICENSES/). The MIT License applies only to original project contributions. This document is a prominent notice that the project modifies selected upstream installed files; it does not determine whether any particular source fragment is legally subject to an upstream license or establish legal compliance.

This project is not affiliated with, endorsed by, sponsored by, or supported by n8n, LangChain, or OpenAI.
