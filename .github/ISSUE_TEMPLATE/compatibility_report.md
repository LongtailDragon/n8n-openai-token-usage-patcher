---
name: Compatibility report
about: Share results for an n8n image or layout outside the documented target
labels: compatibility
---

## Safety confirmation

- [ ] I removed secrets, credentials, backup contents, execution exports, and copied n8n source from this report.
- [ ] I used only the read-only `bash patch.sh check` command unless I explicitly say otherwise.

## Environment

- n8n image and version:
- Package manager/image layout, if known:
- Host operating system:
- Docker/Compose version:
- Deployment method:

## Command and sanitized result

```text
bash patch.sh check

```

## Result

<!-- Did the layout pass, fail, or require a named container? Include no sensitive details. -->

## Additional context

<!-- Optional safe details that could help reproduce the layout. -->
