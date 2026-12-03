# Changelog

All notable changes to this project are documented in this file.

## [1.0.0] - 2026-12-02

### Added

- Installer support for preserving OpenAI Responses and Embeddings usage metadata in n8n `3.4.1`.
- Safe `check`, `apply`, `verify`, and rollback operations with protected host-side backups.
- Local fixture, migration, idempotency, rollback, and shell-test coverage.
- Public-project documentation: contribution guidance, security reporting policy, issue templates, line-ending rules, and execution-data privacy disclosure.

### Validated

- Packaged installer lifecycle (`check`, `apply`, `verify`, rollback, and post-rollback verification) against a real Docker container running n8n `3.4.1`.

### Limitations

- Support is limited to the documented n8n `3.4.1` Docker Compose/Linux layout.
- Full document batching, retries, failure recovery, and concurrent production executions remain runtime-unverified.
