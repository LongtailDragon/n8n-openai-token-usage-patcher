# Validation report — 22-file embedding extension

## Changes

- `patch.js`: complete embedding capture, both wrapper branches, and proxy extraction; recognizes prior compact and braced Chat-only accessors and known formatting variants of embedding blocks. Existing RPC transformations remain unchanged.
- `rollback.js`: validates exact target sets for 6-, 16-, and 22-file backups; accepts legacy unversioned and version-2 manifests. Current-source hash checks remain in place.
- `patch.sh`: provides discovery, backup, apply, verify and rollback orchestration for the expanded manifest.
- `tests/patcher.test.js`: repaired incomplete fixtures and added migration, idempotency, unknown accessor rejection and mocked queued-response isolation tests.
- `README.md`: expanded usage, migration and limitations documentation.

## Local results

Node.js v22.16.0: six Node tests passed; both shell tests passed; JavaScript and Bash syntax checks passed. The packaged installer was also exercised on a real Docker container running n8n `3.4.1`, covering `check`, `apply`, `verify`, rollback, and post-rollback verification.

Commands:

```sh
node --test tests/patcher.test.js
bash tests/backup-directory.test.sh
bash tests/patch-sh.test.sh
node --check patch.js
node --check rollback.js
bash -n patch.sh
```

The automated tests use synthetic source fixtures and mocked API responses, not an installed n8n package tree. The migration test constructs a braced 16-file state from the full fixture; the compact prior accessor is recognized by the installer but has not been separately exercised. The mock queue test exercises capture outside a scheduled callback, not the actual LangChain scheduler. Docker validation was completed separately on a real n8n `3.4.1` container.

## Remaining validation limits

The packaged installer has passed real Docker/n8n `3.4.1` validation. Full document batching, retries, failure recovery, and concurrent production executions remain runtime-unverified. The compact prior accessor is recognized but was not separately exercised in the automated suite. Anchor checks and syntax checks are not a full security or semantic compatibility audit.

The release deliberately excludes backups and credentials. Do not commit or share backups: they include complete copies of installed n8n source files.
