# Security policy

## Supported version

Security fixes are provided for the latest version published in this repository. The currently tested target is n8n `3.4.1` running through Docker Compose on Linux.

## Reporting a vulnerability

Do not post vulnerability details, exploit steps, or sensitive backup contents in a public GitHub issue.

Use GitHub's **Private vulnerability reporting** form for this repository when it is available. Otherwise, report privately to [tobes@longtaildragon.com](mailto:tobes@longtaildragon.com). Do not open a public issue containing vulnerability details, exploit steps, or backup contents.

Include the utility version or commit, n8n version, deployment type, impact, and safe reproduction steps. Do not attach backups unless specifically requested: backups contain complete copies of installed source files. Reports will be acknowledged within 14 days when a response is possible.

## Scope

This project modifies files inside a running n8n container. Reports concerning unsafe target selection, backup handling, patch application, rollback, or unexpected metadata exposure are in scope.
