<div align="center">

<img src="https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/http-forge-icon.png" alt="HTTP Forge" width="120"/>

# HTTP Forge 🔨

**Design, run, and fix API tests — in VS Code, in CI, and with AI agents.**

A local-first, Postman-compatible API client and test runner. No account, no cloud, MIT-licensed.

[![Marketplace](https://img.shields.io/visual-studio-marketplace/v/henry-huang.http-forge?label=VS%20Code%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge)
[![Downloads](https://img.shields.io/visual-studio-marketplace/d/henry-huang.http-forge)](https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](https://github.com/hsl1230/http-forge/blob/main/LICENSE)
[![MCP Server](https://img.shields.io/badge/MCP-60%2B%20tools-blueviolet)](https://hsl1230.github.io/http-forge/docs/mcp-server.html)
[![GitHub Copilot](https://img.shields.io/badge/GitHub%20Copilot-native-blue?logo=github)](https://hsl1230.github.io/http-forge/docs/extension.html#11-ai-features)

[Install for VS Code](https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge) · [Try the 60-second demo](https://github.com/hsl1230/http-forge/tree/main/demo) · [Docs site](https://hsl1230.github.io/http-forge/) · [MCP server](https://hsl1230.github.io/http-forge/docs/mcp-server.html)

</div>

<img src="https://raw.githubusercontent.com/hsl1230/http-forge/main/docs/videos/http-forge-loop.gif" alt="The HTTP Forge loop: design or discover, generate, run, report, fix, and re-run until green" width="100%"/>

*The full loop in 22 seconds. [Watch the full demo (98s)](https://cdn.jsdelivr.net/gh/hsl1230/http-forge@main/docs/videos/e2e-api-testing-through-ai.mp4) · [Longer walkthrough (4 min)](https://cdn.jsdelivr.net/gh/hsl1230/http-forge@main/docs/videos/e2e-api-testing-through-ai-2.mp4) · [Introduction (64s)](https://cdn.jsdelivr.net/gh/hsl1230/http-forge@main/docs/videos/introduction.mp4).*

---

## Why HTTP Forge

- **One workspace for the whole API lifecycle.** Requests, assertions, suites, environments, scripts, and run results live in your repository as plain files.
- **Git-native by design.** One file per request, readable diffs, shared history, and suite storage that works with code review.
- **AI agents that can help without rewriting your files.** A built-in MCP server with safe defaults: read, run, and diagnose first; reviewed previews before any replacement or deletion.
- **No account, no cloud, no lock-in.** Run locally in VS Code or headlessly in CI. Import Postman v2.1 collections, OpenAPI 3.0, and HAR.
- **Closes the loop.** Design or discover APIs, generate tests, run them, diagnose failures, propose fixes, and re-run until green — with you in control at every edit.

| Stage | What happens |
|---|---|
| **Design** or **Discover** | Create an API by hand, design one from a plain-English intent, or scan a backend for endpoints with provenance and confidence. |
| **Generate** | Turn endpoints into requests, suites, workflows, and docs. |
| **Edit** | Refine requests, bodies, assertions, environments, and scripts; import Postman, OpenAPI, or HAR. |
| **Run** | Execute requests, collections, folders, and suites — HTTP, GraphQL, WebSocket, and Socket.IO. |
| **Report** | Inspect results and statistics, diagnose failures, and export HTML or JUnit reports. |
| **Fix ↺** | Review assertion repairs and stale-suite updates, then re-run until green. |

*See the full loop in the [Getting Started guide](https://hsl1230.github.io/http-forge/docs/getting-started.html).*

---

## Safe agent defaults in 1.3.0

AI agents are treated as **untrusted advisors** by default — they can read, run, and propose, but changes to existing files need a reviewed preview.

- **Read, run, diagnose first.** The default `mcp.toolProfile` is `execution`. Authoring tools require opting in with `author` or `full`.
- **Previews before replacing or deleting.** With the default `mcp.mutationPreview: "required"`, a write that replaces or deletes existing content takes two steps: call with `dryRun: true` to get a diff and `previewHash`, then repeat with the hash once a human approves. Stale previews are rejected. Writes into empty targets apply directly.
- **Auditable and persistent.** Applies, rejections, and missing-preview refusals are logged to `.http-forge/audit/mutations.jsonl` without values. Repair proposals persist in `.http-forge/proposals/` across restarts.
- **Bounded, redacted output.** Every tool result, including flat run outputs, is redacted and capped at `mcp.maxOutputBytes` (64 KiB by default), with truncation metadata when cut.

*Details: [MCP write safety](https://hsl1230.github.io/http-forge/docs/mcp-server.html#write-safety--previews-and-profiles) · [Security & redaction](https://hsl1230.github.io/http-forge/docs/security.html) · [1.3.0 changelog](https://github.com/hsl1230/http-forge/blob/main/CHANGELOG.md).*

---

## Quickstart in VS Code

1. **Install** [HTTP Forge from the Marketplace](https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge).
2. **Open a workspace folder.** If it does not have a workspace yet, run `http-forge init` from the [CLI](https://hsl1230.github.io/http-forge/docs/cli-standalone.html) or create `.http-forge/http-forge.config.json` (see [Configuration](https://hsl1230.github.io/http-forge/docs/configuration.html)).
3. **Create a request.** In the HTTP Forge sidebar, choose **New Collection**, then right-click it and choose **New Request**; set the method, URL, and environment.
4. **Send it.** Inspect the response. If the request has no assertions, review the suggested `pm.test()` checks and apply them to the post-response script, where you can edit them.
5. **Run a suite.** Add requests to a suite and run it in VS Code, or run it headlessly in CI.

**Prefer the terminal?**

```bash
npm install -g @http-forge/cli
http-forge init
http-forge launch --examples
```

`http-forge init` scaffolds `.http-forge/AGENTS.md`, an environment, and collections/suites folders. `launch --examples` clones the examples workspace and serves it in the local web workbench; add `--vscode` to open it in the VS Code profile instead.

**Want a deterministic local demo?** The [demo workspace](https://github.com/hsl1230/http-forge/tree/main/demo) has one collection (`Orders API`), three chained requests, a local mock server, one suite (`Orders API flow`), and a Playwright test for the generated clients:

```bash
node demo/mock-server.mjs

# terminal 2
npx -y -p @http-forge/cli http-forge run suite "Orders API flow" --workspace demo --env demo --format table

# generate typed clients and run them in Playwright (see demo/README.md)
npx -y -p @http-forge/cli http-forge generate client --input demo/collections --out demo/playwright/api-clients
npm install --prefix demo/playwright && npm test --prefix demo/playwright
```

Full walkthrough, including AI-assisted tests and suites: [Getting Started](https://hsl1230.github.io/http-forge/docs/getting-started.html).

---

## Screenshots

| Suggest assertions from the last response | Run a collection or suite |
|---|---|
| <img src="https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/screenshots/suggest-assertions.png" width="100%" alt="Suggest assertions from a response"/> | <img src="https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/screenshots/run-a-collection.png" width="100%" alt="Running a collection in VS Code with per-request results"/> |
| *Suggested assertions are written into the request's post-response script, where you can edit them.* | *Run in VS Code and see pass/fail, timings, and per-request results.* |

| Discovered APIs and reports | Review and apply a fix |
|---|---|
| <img src="https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/screenshots/discovery-and-report.png" width="100%" alt="Discovered APIs tree and HTML test report"/> | <img src="https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/screenshots/run-and-fix-collection-in-ai.png" width="100%" alt="Run and fix a collection with AI assistance"/> |
| *Endpoints discovered from backend source, next to run reports.* | *Agent-proposed fixes are reviewable and nothing replaces your files without approval.* |

More captures (request builder, auth, environments, script completion, OpenAPI schemas): [Send a request](https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/screenshots/send-a-request.png) · [OAuth 2.0](https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/screenshots/oauth2.0.png) · [Environment editor](https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/screenshots/edit-environment.png) · [Template completion](https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/screenshots/template-code-completion.png) · [OpenAPI schema](https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/screenshots/open-api-type.png) · [Import Postman collection](https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/screenshots/import-postman-collection.png).

---

## Use cases

### AI-assisted API testing — with the human in the loop
Ask GitHub Copilot (or your configured OpenAI, Anthropic, or OpenAI-compatible model) to draft tests, refine assertions, or explain a failure. Review the proposed changes, apply them, and re-run. The MCP server lets agents drive the same lifecycle, while safe defaults keep authoring explicit and every replacement previewed.

### Discover a backend and keep tests in sync
Scan a workspace with six framework providers — Express, Nest, Fastify, AWS Lambda, Spring, and FastAPI — and browse endpoints with method, path, confidence, and source provenance. Generate requests or a runnable suite from discovered endpoints, detect drift when source changes, and regenerate while preserving hand edits.

*Links: [Discovered APIs](https://hsl1230.github.io/http-forge/docs/extension.html#12-discover-apis) · [Discovering endpoints from source](https://hsl1230.github.io/http-forge/articles/discovering-api-endpoints-from-source.html) · [Getting Started](https://hsl1230.github.io/http-forge/docs/getting-started.html).*

### QA gate in one command
Run **HTTP Forge: QA Check API (Discover, Generate, Run, Report)** from the Command Palette, or `http-forge qa` in CI (exit codes: 0 pass/dry-run, 2 infrastructure or usage error, 3 gate failure on assertions or drift, with `--fail-on-drift`). The same gate is available to agents through the `qa_api` MCP tool.

*Links: [MCP workflows](https://hsl1230.github.io/http-forge/docs/mcp-tool-workflows.html) · [CLI guide](https://hsl1230.github.io/http-forge/docs/cli-standalone.html).*

### Design an API from an intent
Describe what you need in plain English and get a reviewable package: OpenAPI spec, imported collection, generated suite and workflow chains, and docs. Run it from the Command Palette (**Design an API from Intent (AI)**), with `http-forge architect "<intent>"`, or via the `design_api_from_intent` MCP tool.

*Links: [Getting Started](https://hsl1230.github.io/http-forge/docs/getting-started.html) · [AI features](https://hsl1230.github.io/http-forge/docs/extension.html#11-ai-features).*

---

## Migrate from Postman

Export a Postman v2.1 collection, import it into HTTP Forge (or import a Postman environment with **HTTP Forge: Import Postman Environment**), and run it in VS Code or headlessly in CI. The built-in `pm.*` compatibility layer plus `pm.test()` / `pm.expect()` assertions cover most collection scripts. Check the [compatibility matrix](https://hsl1230.github.io/http-forge/docs/postman-compatibility-matrix.html) and [script compatibility reference](https://hsl1230.github.io/http-forge/docs/postman-compatibility.html) for exact coverage and known gaps before migrating large suites.

*More: [Import/Export guide](https://hsl1230.github.io/http-forge/docs/import-export.html) · [HTTP Forge vs Postman](https://hsl1230.github.io/http-forge/docs/comparison-postman.html).*

**How HTTP Forge is different**

- **Local-first and Git-friendly** — inspect and review collections as files; no account required.
- **Native MCP server** — agents work in the same workspace and respect write-safety previews.
- **Closed lifecycle** — design/discover, generate, edit, run, report, and fix, not just send requests.
- **OpenAPI round-trip and TypeScript codegen** — reuse one collection for tests, docs, typed clients, and Playwright.
- **Secrets without hardcoding** — OS keychain and cloud secret providers, with automatic redaction in persisted output.
- **Open-source core** — MIT-licensed `@http-forge/core` you can audit.

---

<details>
<summary><strong>Full feature reference (click to expand)</strong></summary>

<br>

**Request builder and tester**
- HTTP methods and request types: HTTP, WebSocket, and Socket.IO requests in the same collection; GraphQL bodies with schema introspection.
- Query, header, and path parameters with enable/disable toggles.
- Auth: OAuth 2.0 (Authorization Code + PKCE, Client Credentials, Password, Implicit), Bearer, Basic, and API Key.
- Body types: JSON, form-data, raw text, binary, and GraphQL; per-request scripts and tests.
- Response viewer: status, time, and size; headers and cookies tables; body formatting; HTML preview toggle; test results; and visualizer.
- WebSocket/Socket.IO: saved text and binary messages (Base64/Hex), frame inspector with search, diff, hexdump, and copy; Socket.IO events, listeners, and acknowledgements. Headless runs assert against a JSON frame transcript.
- [Request Tester guide](https://hsl1230.github.io/http-forge/docs/request-tester.html) · [WebSocket examples](https://github.com/hsl1230/http-forge/blob/main/docs/reference/websocket-examples.md)

**Collections, environments, and secrets**
- Per-request files in a folder layout for clean Git diffs, drag-and-drop, duplicate, and file-watching auto-reload.
- Variable levels, resolution order, environment selection, and the template engine with filters, expressions, and dynamic variables.
- OS keychain secrets; cloud providers for AWS Secrets Manager, Azure Key Vault, GCP Secret Manager, HashiCorp Vault, 1Password, and Doppler via `{{secret:alias/path}}`.
- Local history and shared history for team runs.
- Automatic redaction of tokens, passwords, and credentials in persisted files and agent results.
- [Collections & requests](https://hsl1230.github.io/http-forge/docs/collections-requests.html) · [Environments & variables](https://hsl1230.github.io/http-forge/docs/environments-variables.html) · [Template syntax](https://hsl1230.github.io/http-forge/docs/template-syntax.html) · [Secret providers](https://hsl1230.github.io/http-forge/docs/secret-providers.html) · [Security](https://hsl1230.github.io/http-forge/docs/security.html) · [History](https://hsl1230.github.io/http-forge/docs/history-shared.html)

**Scripts, assertions, suites, and reports**
- Pre-request and post-response scripts with the `pm` and `hf` APIs: variables, `pm.sendRequest`, cookies, CryptoJS, dynamic template resolution, and execution flow control.
- `pm.test()` and `pm.expect()` assertions, JSON Schema checks, console output, and visualizer support.
- Cross-collection test suites with request, script, block, if/else, switch, for, and while nodes, a tree flow editor, and branch controls.
- Request-count estimates with live adjustment, iterations, pass/fail summary, latency statistics (P50/P90/P95/P99), pass rate, and error breakdown.
- Run history, HTML reports, JUnit XML, CLI and CI execution, AI failure analysis, and deterministic diagnosis with evidence clusters and cascade groups.
- [Scripts & assertions](https://hsl1230.github.io/http-forge/docs/scripts-assertions.html) · [Test suites](https://hsl1230.github.io/http-forge/docs/test-suites.html) · [Debugging & diagnosis](https://hsl1230.github.io/http-forge/docs/debugging.html)

**AI and MCP**
- GitHub Copilot by default, or bring your own key for OpenAI, Anthropic, or an OpenAI-compatible endpoint.
- Suggest assertions, explain failures, fix tests, generate scripts and request bodies, generate scenarios, heal assertions, scan for hardcoded values, enhance collections, and analyze test coverage.
- Inline ghost-text autocomplete in script editors, plus manual completion.
- Agent skills in `.http-forge/skills/` and workspace business context in `.http-forge/knowledge/**/*.md`, both loaded into AI prompts.
- Built-in MCP server with 60+ tools, tool modes (`flat`, `drilldown`, `execution-only`), capability profiles (`execution`, `read-only`, `diagnose`, `maintain`, `author`, `full`), guided prompts, bounded resources, and bounded, redacted output.
- Auto-generated `.http-forge/AGENTS.md` teaches agents the workspace schema and safe authoring path.
- [AI features](https://hsl1230.github.io/http-forge/docs/extension.html#11-ai-features) · [MCP server guide](https://hsl1230.github.io/http-forge/docs/mcp-server.html) · [MCP workflows](https://hsl1230.github.io/http-forge/docs/mcp-tool-workflows.html)

**Discovery, API design, and OpenAPI**
- Scan Express, Nest, Fastify, AWS Lambda, Spring, and FastAPI projects for endpoints, grouped by framework with method, path, confidence, and source provenance.
- Generate requests, runnable suites, and workflow chains from discovered endpoints; detect drift when source changes and propose updates while preserving hand edits.
- Design a complete API from an intent: OpenAPI spec, collection, suite, workflows, and docs in one reviewable package.
- Import OpenAPI 3.0, Postman v2.1, HAR, and curl; export OpenAPI, Postman, and REST Client files.
- [Discovered APIs](https://hsl1230.github.io/http-forge/docs/extension.html#12-discover-apis) · [Import/Export](https://hsl1230.github.io/http-forge/docs/import-export.html) · [OpenAPI solution](https://github.com/hsl1230/http-forge/blob/main/docs/developer/OPENAPI-SOLUTION.md)

**TypeScript codegen and Playwright**
- Generate typed TypeScript API clients from collections with `@http-forge/codegen`.
- Use generated clients in Playwright tests with `@http-forge/playwright`.
- [Codegen guide](https://hsl1230.github.io/http-forge/docs/codegen.html) · [Playwright guide](https://hsl1230.github.io/http-forge/docs/playwright.html)

**Custom modules and advanced workflows**
- Extend script behavior with custom modules via `scripts.modulePaths` in the workspace config.
- Run suites, folders, or collections headlessly; emit HTML and JUnit reports; gate CI with exit codes.
- Generate docs for a collection with the CLI.
- [Custom modules](https://hsl1230.github.io/http-forge/docs/custom-modules.html) · [CLI & standalone guide](https://hsl1230.github.io/http-forge/docs/cli-standalone.html) · [Configuration](https://hsl1230.github.io/http-forge/docs/configuration.html)

</details>

---

## HTTP Forge family

| Component | Purpose |
|---|---|
| [`http-forge`](https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge) (VS Code extension) | Main UI for collections, requests, environments, suites, discovery, and AI workflows. |
| [`@http-forge/cli`](https://hsl1230.github.io/http-forge/docs/cli-standalone.html) | Terminal and CI entry point: run, view, init, generate, mcp, qa, architect, and more. |
| [`@http-forge/codegen`](https://hsl1230.github.io/http-forge/docs/codegen.html) | Typed TypeScript API clients generated from collections. |
| [`@http-forge/playwright`](https://hsl1230.github.io/http-forge/docs/playwright.html) | Runtime and fixtures for generated clients in Playwright tests. |
| [`@http-forge/core`](https://github.com/hsl1230/http-forge.core) | Open-source (MIT) execution engine, Postman compatibility layer, and redaction. |

*Core source: [https://github.com/hsl1230/http-forge.core](https://github.com/hsl1230/http-forge.core).*

---

## Documentation

- **[Docs site](https://hsl1230.github.io/http-forge/)** — guides, references, and articles.
- **[Getting Started](https://hsl1230.github.io/http-forge/docs/getting-started.html)** — setup, first request, AI tests, and suites.
- **[User Guide](https://hsl1230.github.io/http-forge/docs/index.html)** — every guide and reference chapter.
- **[MCP Server](https://hsl1230.github.io/http-forge/docs/mcp-server.html)** — setup, tools, profiles, and write safety.
- **[CLI & CI/CD](https://hsl1230.github.io/http-forge/docs/cli-standalone.html)** — commands, reporters, and pipeline patterns.
- **[Configuration](https://hsl1230.github.io/http-forge/docs/configuration.html)** — workspace config, storage layout, and settings.
- **[Architecture](https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/architecture.png)** — how the extension, CLI, and MCP server share one workspace.
- **[Contributing](https://github.com/hsl1230/http-forge/blob/main/CONTRIBUTING.md)** — development workflow and conventions.
- **[Changelog](https://github.com/hsl1230/http-forge/blob/main/CHANGELOG.md)** — what changed in each release.
- **[Troubleshooting](https://hsl1230.github.io/http-forge/docs/troubleshooting.html)** — common fixes and FAQs.

---

## License

MIT. No account or cloud required. The core is free and open source; team features may come later.
