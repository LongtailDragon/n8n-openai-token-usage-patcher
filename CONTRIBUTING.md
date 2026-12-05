# Contributing

Thanks for improving and extending this n8n usage-metadata patcher. Contributions that add safely validated support for other n8n versions, Windows or macOS hosts, standalone Docker, npm-based installs, and different package layouts are welcome.

## Current validated baseline and expansion policy

- The current documented baseline is n8n `3.4.1` running in the Docker Compose/Linux layout.
- The baseline is not a limit on contributions. Please propose additional platform, installation, package-layout, or n8n-version support when it can be tested safely and documented clearly.
- Do not claim a new environment is supported until its installation, `check`, `apply`, `verify`, rollback, and post-rollback behavior have been validated in that environment.
- Do not submit backups, n8n source archives, credentials, execution exports, customer workflow data, or `.env` files. Backups contain complete copies of installed n8n source files.

## Before opening a pull request

1. Keep changes focused and update `README.md`, `VALIDATION.md`, and `CHANGELOG.md` when behavior or validation coverage changes.
2. Add or update fixtures and tests for each behavioral change.
3. Run the local checks:

   ```sh
   node --test tests/patcher.test.js
   bash tests/backup-directory.test.sh
   bash tests/patch-sh.test.sh
   node --check patch.js
   node --check rollback.js
   bash -n patch.sh
   ```

4. For changes to patch anchors, package layout assumptions, backup/rollback behavior, or orchestration, validate `check`, `apply`, `verify`, rollback, and post-rollback verification on a disposable installation representing every newly claimed environment. Use the appropriate host and install method—for example, a Windows host with an npm install or a Docker host with a Compose deployment.
5. Describe the exact n8n version/image, installation method, host OS, test commands, and results in the pull request. State whether the change preserves the existing baseline or adds a new compatibility target.

## Release validation on Linux or WSL

Before a public release, run the commands in [VALIDATION.md](VALIDATION.md) from Linux or WSL. The two symbolic-link security tests must run and pass; a Git Bash run that prints either symbolic-link skip message is not sufficient release evidence. The automated suite uses synthetic fixtures, mocked Docker paths, and simulated filesystem faults. It complements, but does not replace, real Docker runtime validation against the documented n8n `3.4.1` target.

## Compatibility-expansion pull requests

For a contribution that adds a new n8n version, operating system, or installation method:

- Keep existing supported paths working, unless the pull request explicitly documents a deliberate compatibility change.
- Make path, shell, and package-root handling portable rather than hard-coding a contributor’s machine or deployment details.
- Add targeted fixture or integration coverage for the new layout where practical.
- Update the README compatibility table and `VALIDATION.md` with exactly what was exercised and what remains unverified.

## Reporting bugs

Use the issue templates. Include only safe diagnostic details such as version, deployment type, and sanitized output from the read-only `bash patch.sh check` command. Do not attach backups or source files copied from an installed n8n container.

## Security issues

Follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
