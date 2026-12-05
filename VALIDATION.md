# Validation report — 22-file embedding extension

## Changes

- `patch.js`: complete embedding capture, both wrapper branches, and proxy extraction; recognizes prior compact and braced Chat-only accessors and known formatting variants of embedding blocks. Existing RPC transformations remain unchanged.
- `rollback.js`: validates supported n8n version and exact target sets for 6-, 16-, and 22-file backups; accepts legacy unversioned and version-2 manifests. Current-source and compensating-recovery hash checks remain in place.
- `patch.sh`: provides discovery, state classification, protected backup, apply, verify and rollback orchestration for the expanded manifest.
- `tests/patcher.test.js`: covers migration, idempotency, state classification, rollback-version rejection, compensating recovery under simulated filesystem failures, unknown accessor rejection, and mocked queued-response isolation.
- `README.md`: expanded usage, migration and limitations documentation.

## Required Linux or WSL release validation

Before publication, run the complete automated suite from a Linux shell or WSL environment that supports symbolic links:

```sh
node --test tests/patcher.test.js
bash tests/backup-directory.test.sh
bash tests/patch-sh.test.sh
node --check patch.js
node --check rollback.js
node --check tests/patcher.test.js
bash -n patch.sh
bash -n tests/backup-directory.test.sh
bash -n tests/patch-sh.test.sh
git diff --check
```

Both symbolic-link security checks must execute and pass. A release is blocked if either suite reports `Skipping symbolic-link backup-directory test` or `Skipping symlink test`; Git Bash results with skipped symbolic-link checks are insufficient for publication validation.

The automated tests use synthetic source fixtures, mocked API responses, mocked Docker command paths, and simulated filesystem failures. They do not start an n8n Docker container or exercise a real LangChain scheduler. The migration test constructs a braced 16-file state from the full fixture; the compact prior accessor is recognized by the installer but has not been separately exercised. Actual Docker runtime validation is a separate release requirement: validate the documented n8n `3.4.1` image with `check`, fresh `apply`, `verify`, restart, runtime Responses and embedding usage capture, rollback, and post-rollback verification.

## Completed release validation — December 5, 2026

- The JavaScript regression suite completed inside a temporary Linux Docker container based on `n8nio/n8n:3.4.1`: 13 tests passed, with zero failures and zero skips.
- The shell integration suite and dedicated backup-directory security suite passed under WSL. Both symbolic-link security tests executed and passed without a skip.
- Real Docker validation confirmed all 22 targets as patched, then restored all 22 targets through rollback. Post-rollback source verification recognized all 22 targets as original; after restart, the removed custom `usageData()` accessor returned `null`.
- A fresh reinstallation modified exactly 22 targets, created a new backup, and passed patched-file verification. The post-install restart succeeded. Earlier real Docker idempotency validation also succeeded.
- Runtime Responses API and embedding executions captured complete tested metadata; raw and normalized token counts matched for both tested flows.

## Remaining validation limits

The packaged installer has passed real Docker/n8n `3.4.1` validation for the documented flows. Full document batching, API retry and failed-request recovery, concurrent production executions, File Search, Code Interpreter, and nonzero image generation remain runtime-unverified. The compact prior accessor is recognized but was not separately exercised in the automated suite. Anchor checks and syntax checks are not a full security or semantic compatibility audit, and metadata capture is not complete billing reconciliation.

The release deliberately excludes backups and credentials. Do not commit or share backups: they include complete copies of installed n8n source files.
