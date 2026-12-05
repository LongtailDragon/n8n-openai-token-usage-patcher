# n8n OpenAI Responses and Embeddings usage patch

Preserves OpenAI Responses API and Embeddings API billing metadata in AI sub-node execution data.

It also exposes that preserved metadata to downstream backend workflow nodes:

```javascript
{{ $('OpenAI Chat Model').usageData() }}
```

Replace `OpenAI Chat Model` with the actual Chat Model node name. The method returns an array containing records for every recorded invocation of that node in the current workflow execution. It does not inspect other executions and does not alter execution data.

## Use in an Edit Fields node

1. Add an **Edit Fields** node after the AI Agent.
2. Add a field named `openai_usage` and set its type to **Array**.
3. Set its expression to `{{ $('OpenAI Chat Model').usageData() }}`.
4. Enable **Include Other Input Fields** if the original agent output should be retained.

Example output (illustrative, not a complete OpenAI API schema):

```json
[{"run_index":0,"execution_status":"success","source_node":"AI Agent","source_run_index":0,"model_name":"gpt-5.6-terra","metadata_found":true,"providerMetadata":{"response_id":"resp_example","service_tier":"default","created_at":1796249499,"usage_metadata":{"input_tokens":13739,"output_tokens":540,"total_tokens":14279,"input_token_details":{"cache_read":0},"output_token_details":{"reasoning":170}},"raw_usage":{"input_tokens":13739,"input_tokens_details":{"cached_tokens":0,"cache_write_tokens":5563},"output_tokens":540,"output_tokens_details":{"reasoning_tokens":170},"total_tokens":14279},"tool_usage":{"web_search":{"num_requests":1}},"tool_calls":[{"id":"ws_example","type":"web_search_call","status":"completed","action_type":"search"}],"tool_configuration":[{"type":"web_search","search_context_size":"low"}]}}]
```

A record with `metadata_found: false` means the accessor could not retrieve preserved metadata for that recorded run; it does not prove that the provider charged nothing.

## Tested installation — read this first

| Requirement | Status |
| --- | --- |
| n8n version | **Tested: exactly `3.4.1`** |
| Installation type | **Tested: Docker Compose deployment** |
| Server operating system | **Tested: Linux with Bash and Docker access** |
| Internal packages | **Expected: LangChain OpenAI `1.4.1` and `1.4.4` in n8n's standard package layout** |
| Other n8n versions | **Not yet tested** |
| Standalone Docker / `npm` / non-container n8n installations | **Not yet tested** |
| Windows or macOS Docker hosts | **Not yet tested** |
| Custom n8n images with a different internal layout | **Not yet tested** |

The utility's `check` command is safe to run on any installation: it only inspects the installed files and changes nothing. If it reports a compatible layout, you may choose to try `apply`, but use a maintenance window and keep the automatic backup. An n8n image upgrade or container recreation removes the patch, so run `check` again afterward.

## 1. Copy the utility to the Linux server

Run these commands in an SSH terminal connected to the **Linux server that runs Docker and n8n**. Do not run them inside the n8n container.

First, make sure Docker is available to your current account:

```sh
docker ps
```

If that command lists containers (or an empty list), continue. If it says permission is denied, use an account with Docker access before proceeding.

### Recommended: clone the repository

Install Git if `git --version` reports that it is missing, then clone the repository into your home directory:

```sh
cd ~
git clone https://github.com/LongtailDragon/n8n-openai-token-usage-patcher.git
cd n8n-openai-token-usage-patcher
```

The public repository can be cloned without GitHub credentials. If you use a private fork or a private mirror instead, follow your organization’s normal Git authentication policy and never place access tokens in this repository, a Compose file, or a shell script.

### Alternative: copy the folder over SSH

If you do not want GitHub credentials stored or entered on the server, copy the complete repository folder from your computer to the server with an SFTP client or `scp`. Place it in your server account's home directory, then open an SSH terminal and enter its directory:

```sh
cd ~/n8n-openai-token-usage-patcher
```

The folder must include `patch.sh`, `patch.js`, and `rollback.js`, not only this README.

## 2. Check compatibility before changing anything

From the copied repository directory, run the read-only check. It changes nothing:

```sh
bash patch.sh check
```

If the check succeeds, the script found exactly one compatible running container. If it reports no compatible container or multiple compatible containers, do not apply the patch yet. Identify the production n8n container with `docker ps`, then run the check with its name or ID:

```sh
docker ps
bash patch.sh check my-n8n-container
```

Replace `my-n8n-container` with the actual container name or ID. Explicit selection bypasses automatic discovery, but it does **not** bypass the compatibility checks.

## 3. Apply and verify

Schedule a maintenance window and stop incoming executions first. When you are ready, run:

```sh
bash patch.sh apply my-n8n-container
bash patch.sh verify my-n8n-container
docker restart my-n8n-container
```

If automatic discovery found one compatible container in step 2, you may omit the container name for `apply` and `verify`:

```sh
bash patch.sh apply
bash patch.sh verify
```

Verify a real Responses API execution after the restart. `check` is read-only. Before `apply` creates a host-side backup, it classifies all 22 target files. If they are all original, it creates the backup, writes with root inside the selected container, and retains the existing post-apply verification and automatic rollback behavior. If they are all patched, it performs patch-anchor and JavaScript syntax verification and exits successfully without creating a backup, modifying files, or requiring a restart. This does not validate complete files against a cryptographic hash allowlist. Any mixed state is rejected before backup creation. Backups default to `$HOME/n8n-openai-patch-backups` (override with `N8N_PATCH_BACKUP_DIR`). The backup directory must be owned by the account running the utility, must not be writable by group or others, and cannot be a symlink. Keep backups private and outside the repository.

## Roll back if needed

Use the backup path displayed by `apply`, then restart the container if files were restored:

```sh
bash patch.sh rollback my-n8n-container /absolute/path/to/backup.json
docker restart my-n8n-container
```

Rollback requires an explicit container name or ID. It independently confirms that the installed n8n version is exactly `3.4.1` before reading target sources or writing any rollback data. It restores the state before that particular `apply`, not necessarily pristine upstream files. If a rollback write fails, it attempts to restore the exact pre-rollback content of every file whose rollback write was attempted, including a file that may have been partially changed before its write failed. Each recovery write is checked with a cryptographic read-back hash. Rollback exits with failure either way: it reports whether every affected file was recovered and verified, or reports each file that could not be recovered or verified. Only use a backup created by your trusted copy of this utility for that same installation; backups contain complete source files and must be protected like executable code. For installations patched before this utility, retain the original archives separately. Do not run concurrent installations or upgrades. An unrecoverable filesystem failure or abrupt process/container termination can still leave files in an inconsistent state and require manual recovery using the backup.

## Patch scope and migration

The installer manages 22 installed JavaScript files: four Responses converters, two responding-model extraction files, two WorkflowDataProxy files, eight expression-runtime files, four embedding implementations, and two logging wrappers. The existing strict `getNodeUsageData` RPC is unchanged.

The patch engine recognizes pristine, six-file, sixteen-file and complete 22-file states, including the prior compact and manually deployed braced proxy accessors and formatting differences in known embedding blocks. `apply` intentionally accepts only an all-original or all-patched 22-file target set: any legacy or mixed installation must first be restored to a consistent state using a trusted existing backup. Unknown or partial individual file states are rejected; the check validates patch anchors and JavaScript syntax, not complete files against whole-file cryptographic hashes. Backups contain all 22 targets; rollback accepts recognized six-, sixteen- and 22-file manifests, subject to exact current-source hash checks. Rollback of an upgrade restores its immediate prior state. To uninstall an older patch after upgrading, roll back the upgrade first, then use the corresponding older backup.

## Embedding usage

In an Edit Fields node, use an **Array** field:

```javascript
{{ $('Embeddings OpenAI').usageData() }}
```

For multiple sub-nodes, combine their records:

```javascript
{{ [...$('Embeddings OpenAI').usageData(), ...$('Embeddings OpenAI1').usageData()] }}
```

Use the actual node names. Each captured API response produces a separate record, with the same outer run/source fields as Chat Model records. `providerMetadata` contains `request_id`, `model_name`, `model_provider`, `received_at` (local Unix seconds), `input_count`, `usage_metadata` (input/output/total tokens), and `raw_usage` (provider prompt/total tokens). Embedding vectors are not returned by the accessor. Deduplicate embedding charges by `request_id`, not a fabricated Responses API ID. Missing identifiers or usage are null; `metadata_found: true` is not a guarantee of complete billing data.

The packaged installer completed release validation on December 5, 2026 against n8n `3.4.1`. Real Docker executions verified that both Responses API and embedding records preserve complete usage metadata and that normalized token counts match the corresponding raw provider counts. This validates metadata capture for the tested flows; it does not establish complete billing reconciliation or validate unlisted providers, tools, batching, retries, or failure paths.

## Billing guidance and limitations

- Record each response independently and deduplicate billing by `response_id` downstream.
- Reasoning tokens are already included in total output tokens. Cached input and cache-write tokens are components of total input tokens.
- Do not interpret missing usage fields as zero consumption. For Web Search, prefer `tool_usage.web_search.num_requests` when present instead of counting tool-call records.
- The patch returns billing-related metadata; it does not calculate prices or guarantee account-level cost reconciliation.
- The browser expression preview may show `undefined`. Only the backend expression runtime is patched; a real workflow execution returns the array.
- Failed/interrupted-execution recovery, browser-side evaluation, monetary calculations, and external tool charges are outside this patch. Partially successful embedding batches may lose usage when the invocation fails. Multi-batch document embeddings and simultaneous production executions remain runtime-unverified. Azure-specific implementations and other providers are not explicitly supported; custom endpoints are not verified and may use different billing rates. Source maps and TypeScript declarations are unchanged.
- File Search, Code Interpreter, and nonzero image-generation metadata remain runtime-unverified. Shared resources such as reused Code Interpreter containers can require additional attribution logic.
- The patch modifies installed application/dependency files inside the container. Recreating the container or upgrading n8n removes it; run `check` before reapplying. It has not received a comprehensive independent security or regression audit.

## Privacy and execution-data exposure

This patch deliberately preserves selected provider metadata in n8n execution data so it can be used by downstream workflow nodes. Execution-history readers, workflow exports, and any systems that receive exported execution data may therefore see the captured metadata. Depending on the request, this can include response or request IDs, model and usage details, tool-call IDs, Code Interpreter container IDs, File Search vector-store IDs, and billing-related tool configuration. It does not intentionally preserve embedding vectors, prompts, response text, API keys, or OpenAI account credentials.

Treat execution exports and backups as potentially sensitive. Apply your existing access-control, retention, and redaction practices before sharing them.

## Output

`response.generations[0][0].providerMetadata` contains response_id, service_tier, created_at, usage_metadata, raw_usage, tool_usage, tool_calls and tool_configuration. Existing generationInfo and tokenUsage remain unchanged. Tool call/configuration records are intentionally filtered to billing-related fields. Missing fields are not converted to zero.

## Compatibility and limitations

The release-validation cycle completed on December 5, 2026 against n8n `3.4.1`: the JavaScript regression suite passed in a temporary Linux Docker container based on `n8nio/n8n:3.4.1`, the shell and backup-directory suites passed under WSL with both symbolic-link security checks executing, and real Docker validation covered patched-state detection, rollback of all 22 targets, post-rollback source verification and restart, fresh reinstallation, backup creation, idempotency, and post-install verification. Runtime Responses API and embedding executions preserved complete tested metadata with matching raw and normalized token counts. File Search, Code Interpreter, and nonzero image generation remain runtime-unverified. Container sessions and storage may not be attributable to individual requests. Reasoning tokens are part of output tokens. Use provider-reported billable web search counts, not invocation counts. No pricing calculations are performed. The utility checks version, package layout, exact patch anchors and JavaScript syntax, not complete files against whole-file cryptographic hashes; this is not a guarantee of semantic compatibility. Other versions and layouts are untested; `check` will report whether this utility recognizes the installed files. Restarting the same container retains the patch; recreation from an unmodified image removes it. After upgrades or container recreation, run `check` before deciding whether to reapply. Billing workflows should detect missing metadata rather than silently assume zero cost.

## License, attribution, and upstream modifications

The [MIT License](LICENSE) applies only to original project contributions and documentation. It does not grant rights in third-party material. Limited upstream-facing source anchors and contextual fragments remain subject to their applicable upstream licenses, as identified in [NOTICE](NOTICE), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and [UPSTREAM_MODIFICATIONS.md](UPSTREAM_MODIFICATIONS.md). The verbatim reviewed upstream license texts are in [LICENSES](LICENSES/).

**Upstream modification notice:** this project applies modifications to selected files in a user-supplied installed n8n environment. It does not distribute complete n8n, LangChain, or OpenAI package source files. Generated backups do contain complete upstream source files and must not be committed, attached to public issues, or otherwise publicly distributed.

This project is independent and is not affiliated with, endorsed by, sponsored by, or supported by n8n, LangChain, or OpenAI. n8n, LangChain, and OpenAI are trademarks or registered trademarks of their respective owners; their use here is descriptive only and does not grant trademark rights.

The attribution files do not determine whether the retained source fragments are copyrightable, de minimis, or subject to a particular upstream license in every jurisdiction. They do not establish legal compliance or resolve applicability of the n8n Sustainable Use License. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the unresolved questions.

## Portability

No Hostinger-specific paths, Compose settings, or container names are required. The tested package root is `/usr/local/lib/node_modules/n8n/node_modules/.pnpm`; images with different layouts are untested and may not pass the compatibility check. Node.js runs inside the container. The host needs Bash and Docker access, not a separate Node.js installation.

## Backup safety

Retain the backup printed by `apply`, including after a failed post-apply verification: it may be needed for the manual recovery command shown by the utility. A backup file from an attempt that failed before backup creation completed can be incomplete and must not be used. Retain the first pre-patch backup separately; subsequent backups may contain patched files. Do not share backups publicly or commit them: they include complete copies of the patched n8n source files.
