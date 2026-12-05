# Third-party notices and provenance

This file identifies third-party material referenced or included as limited source anchors/context in this repository. It does not replace the applicable upstream licenses.

## License scope

The MIT License in [LICENSE](LICENSE) applies only to original project contributions and documentation. It does not relicense third-party material. The full reviewed upstream license texts are included in [LICENSES](LICENSES/), and the affected modifications are described in [UPSTREAM_MODIFICATIONS.md](UPSTREAM_MODIFICATIONS.md).

## Reviewed component inventory

| Component | Version | Role in this patcher | License identified during exact-package inspection | License text |
| --- | --- | --- | --- | --- |
| `n8n-workflow` | `3.4.1` | Targeted workflow-data proxy files | n8n Sustainable Use License v1.0 | [n8n-SUSTAINABLE-USE-LICENSE.txt](LICENSES/n8n-SUSTAINABLE-USE-LICENSE.txt) |
| `@n8n/ai-utilities` | `1.4.1` | Targeted response-model and embedding-wrapper utility files | n8n Sustainable Use License v1.0 | [n8n-SUSTAINABLE-USE-LICENSE.txt](LICENSES/n8n-SUSTAINABLE-USE-LICENSE.txt) |
| `@n8n/expression-runtime` | `1.4.1` | Targeted bridge, runtime-context, and bundle files | n8n Sustainable Use License v1.0 | [n8n-SUSTAINABLE-USE-LICENSE.txt](LICENSES/n8n-SUSTAINABLE-USE-LICENSE.txt) |
| `@langchain/openai` | `1.4.1` | Targeted Responses converter and embedding files | MIT; Copyright (c) LangChain, Inc. | [langchain-openai-MIT.txt](LICENSES/langchain-openai-MIT.txt) |
| `@langchain/openai` | `1.4.4` | Targeted Responses converter and embedding files | MIT; Copyright (c) LangChain, Inc. | [langchain-openai-MIT.txt](LICENSES/langchain-openai-MIT.txt) |

The exact `@langchain/openai` 1.4.1 and 1.4.4 license texts were compared during review and were identical, so one verbatim copy is included for both versions.

## Material included in this repository

This repository does not include complete upstream package files, Docker images, package archives, generated backups, or `.ee` source paths. It contains original installer/orchestration code plus limited literal anchors and contextual fragments used to recognize and modify user-supplied installed files. The relevant anchors, replacement context, and synthetic test fixtures are identified in [UPSTREAM_MODIFICATIONS.md](UPSTREAM_MODIFICATIONS.md).

## Upstream notices and modification notice

The n8n Sustainable Use License text is reproduced verbatim in [LICENSES/n8n-SUSTAINABLE-USE-LICENSE.txt](LICENSES/n8n-SUSTAINABLE-USE-LICENSE.txt). The LangChain MIT license text and copyright notice are reproduced verbatim in [LICENSES/langchain-openai-MIT.txt](LICENSES/langchain-openai-MIT.txt).

This project applies modifications to the listed upstream components only in a user-supplied installation at runtime. It is not an upstream distribution and does not claim to replace upstream notices.

## Unresolved questions

The following are not resolved by these notices:

- Whether the retained literal source anchors/context fragments are copyrightable, de minimis, or treated as part of an upstream work in a given jurisdiction.
- Whether and how the n8n Sustainable Use License applies to those fragments and to a public patcher that modifies an installed copy.
- How the n8n license statement concerning non-main branches applies to the `n8n@3.4.1` release tag and package artifacts.
- Whether a planned distribution model is commercial or otherwise outside permissions granted by an upstream license.

These are legal and upstream-licensing questions. The attribution structure does not establish legal compliance or grant rights beyond the applicable upstream licenses.
