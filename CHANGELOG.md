# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

### Changed

- `apply` now classifies the complete 22-file target set as all-original, all-patched, or partially patched before creating a backup.
- A fully patched installation is idempotent: it performs patch-anchor and syntax verification without creating a backup, modifying files, or requiring a restart.
- Documentation now distinguishes patch-anchor and JavaScript syntax verification from whole-file cryptographic integrity verification.
- Added licensing-scope, upstream-attribution, and upstream-modification documentation; the MIT grant is now explicitly scoped to original project contributions.

### Fixed

- Partial installations are rejected before backup creation or source modification.
- Rollback independently rejects installed n8n versions other than `3.4.1`.
- Failed rollbacks now verify compensating recovery of every affected target, including writes that may have partially completed, and report unrecovered files individually.

### Tests

- Added regression coverage for installation-state classification, backup-directory security, rollback version validation, and verified compensating recovery under simulated filesystem failures.

### Validated

- Completed the December 5, 2026 release-validation cycle: 13 JavaScript tests passed in a temporary Linux `n8nio/n8n:3.4.1` Docker container; WSL shell and backup-directory suites passed with symbolic-link security checks executing; and real Docker validation covered rollback, reinstallation, idempotency, and tested Responses API and embedding metadata capture.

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
- Full document batching, API retry and failed-request recovery, and concurrent production executions remain runtime-unverified.
