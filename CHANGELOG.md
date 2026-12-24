# Changelog

All notable changes to HTTP Forge will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

### Fixed

- **Cascade groups in the Test Suite diagnosis panel:** suites saved on disk hold only request references, so the panel never found the variable a failed request set and never grouped the failures that used it. Requests are now looked up in their collection.
- **Proposals rejected elsewhere:** the MCP server read `.http-forge/proposals` only at startup, so a proposal rejected from the CLI (`http-forge proposals reject`) or another window could still be applied, and new proposals from other processes were not listed. It now re-reads the folder before listing, claiming or closing a proposal (from `@http-forge/core`).
- **MCP tool profiles in flat mode:** generic tools such as `list_collections` and `get_run_summary` were refused under every profile except `full` in flat tool mode, which `"toolMode": "auto"` uses for workspaces under 100 requests (from `@http-forge/core`).

### Changed

- The generated `AGENTS.md` (version 11) tells agents to use `--agent` on CLI commands, adds an "MCP write safety" section and mentions `http-forge proposals`. Existing guides show as out of date until refreshed.

## 1.3.0 - 2026-12-19

### Added

- **Agent-native MCP surface:** the extension's MCP server now shares the new envelope/budget/redaction boundary, precise output schemas, tool profiles, guided prompts, bounded resources, proposal listing/preview/reject, baseline/history tools and contract validation exposed by core.
- **Diagnosis UI:** the Test Suite diagnosis panel now renders expandable cross-request cascade groups (with dependency/evidence details and links back to the original request results) while keeping the flat cluster view.
- **Trust boundary:** Copilot Chat inline request/response/chat/history data is wrapped in untrusted-evidence markers and redacted; attached file context remains user-reviewable. Diagnosis/audit hooks now record the extension as the audit source.
- **Proposal and audit wiring:** assertion-repair and structural-improvement proposals are registered with the shared proposal registry; structural apply accepts optional `proposalId`/`proposalHash`.
- **MCP tool profile enforcement:** default `mcp.toolProfile` is now `execution` (was `full`). Agents can read, run and diagnose, but cannot create, edit or delete requests, suites or environments until you set `"mcp": { "toolProfile": "author" }` (or `"full"`) in `http-forge.config.json`. Calls to hidden tools fail with `FORBIDDEN` and name the setting.
- **Replacing or deleting writes need a preview:** call the tool with `dryRun: true`, review the diff, then repeat with the returned `previewHash`; otherwise the call fails with `NEEDS_APPROVAL`. Writes into empty targets are unaffected. Set `"mcp": { "mutationPreview": "optional" }` to restore the old behaviour.
- **Flat run tools now go through redaction and output budget:** flat `request__…`, `collection__…`, `folder__…` and `suite__…` run tools now go through the same redaction and output budget as the other MCP tools, and are available in the `execution`, `diagnose` and `maintain` profiles.
- **Proposals persist in `.http-forge/proposals/` and survive a VS Code restart.**

### Changed

- Updated `@http-forge/core` dependency to `^1.3.0`.
- Rebuilt checked-in webview bundles for the cascade diagnosis UI.
- Tool-profile enforcement and body truncation now come from `@http-forge/core` instead of local copies.
- New settings `mcp.mutationPreview` and `mcp.maxOutputBytes` in the config schema and user guide, with a new "Write safety" section in the MCP server guide.

### Fixed

- Stale preview/proposal hashes and mismatched proposal approvals are rejected; the diagnosis panel keeps original failures visible alongside cascade groups.

## 1.2.3 - 2026-12-16

### Added

- **HAR archive import matching** — `HTTP Forge: Import HAR Archive` now matches captured requests against existing defined requests by method and URL path template (including `:param` / `{{var}}` segments and parameter enum/pattern constraints). Matched captures are recorded as request history under the environment whose configured host matches the captured host; if no environment matches, a new environment named after the host is created with `baseUrl` set to the captured origin. Only unmatched captures are created in a new collection (grouped by hostname); if every capture matched, no new collection is created. The Collections and Environments trees refresh after import.
- **Panel and command icons, Suite node card** — the coverage report, environment editor, and test suite panels now use SVG tab icons from `resources/icons/`, Command Palette commands contribute Codicons, and the suite flow editor's node-type picker includes the external **Suite** node.

## 1.2.2 - 2026-12-14

### Added

- **AI Mock Server commands** — `HTTP Forge: Start Mock Server` / `HTTP Forge: Stop Mock Server` build routes from a collection, a natural-language description, or an OpenAPI spec (AI), start a local server via the shared core mock server module, show a server status-bar item, and offer Copy URL / Stop. Uses BYOK or Copilot through `createAiProvider`.
- **Agent Skills command** — `HTTP Forge: Skills (AI Agent)` lists `.http-forge/skills/**/*.md`, opens a skill, or scaffolds a new skill file with `name` / `description` frontmatter. Skills are now also injected into AI prompts through the shared knowledge context (README files excluded).
- **Inline autocomplete settings** — `httpForge.ai.autocomplete.enabled` (default `false`) and `httpForge.ai.autocomplete.triggerMode` (`aggressive` / `debounced` / `manual`). When enabled, Monaco registers ghost-text completion providers in the Request Tester scripts and the Test Suite flow script editor; VS Code's `InlineCompletionItemProvider` for `scripts/*.js` honors the same settings. Manual `Ctrl+Shift+Space` remains available.
- **Coverage trends and HTML export** — the Test Coverage Report panel now uses the shared core coverage calculation, shows a coverage trend series from stored run manifests, and adds an **Export HTML** button (CSP nonce-aware).
- **Per-instance script completion cache** — script completions are cached by script type, cursor line, and content hash; identical requests are served from memory.

### Changed

- **BYOK now applies to every AI feature** — previously some flows constructed `CopilotAiProvider` directly. Architect, QA check, the MCP server executor, env-var suggester, collection enhancer, Request Tester suggestion/completion handlers, the Test Suite panel completion handler, and both inline completion providers now resolve the configured provider through `createAiProvider` / `resolveAiProvider` (BYOK first, Copilot fallback).
- Script completion prompt building, fence trimming, and caching live in `src/infrastructure/ai-script-completion.ts` and are shared by the Request Tester, Test Suite panel, and VS Code inline completion provider.

## 1.2.1 - 2026-12-12

### Added

- Read-only previews for referenced suites in the flow editor and test suite panel.
- Composite plan banner and enhanced suite previews in the test suite panel.

### Changed

- Refactored suite handling in the flow editor and test suite panel/commands.
- Removed unused console service wiring during activation.

### Fixed

- Suite reference handling and staleness context improvements.

## 1.2.0 - 2026-12-11

### Added

- **Heal Suite Assertions** now selects a suite, a saved run, and a failed request, generates a validated AI repair proposal from the recorded response, previews the rewritten post-response script, and applies it only after explicit approval.
- Suite flow editor supports external-suite nodes (`type: "suite"`) with a Suite Ref field (path relative to the suites root, no extension), and the suite tree honours folder-level `_setup` / `_teardown` hook suites. "Run All Suites in Folder" and multi-select runs now build the composite from external suite blocks instead of block-wrapped inlined suites, so each suite appears as a `suite` node (and a named collapsible section in results). Suite nodes also expand to a read-only preview of the referenced suite (loaded fresh from disk) with an "Open Referenced Suite" action; preview content is never saved. The Suite Ref field autocompletes from the workspace suites, validates live as you type, and has an **Open Referenced Suite** button; unresolved refs show a warning on the node card. The tree shows the resolved suite name (ref as tooltip), hook wrappers are marked `(hook)`, preview cards render disabled nodes as disabled, and Open resolves the exact suite from the ref. Nested suite refs inside a preview expand on demand with cycle and depth guards. Generated composite plans (temporary, in-memory) show a banner explaining that suite steps run as referenced suites, hooks wrap each run, and saving creates a real suite. Suite nodes whose referenced suite changed after the suite's last run are marked `· changed` with a tooltip; the marker is refreshed when a run completes.
- Suite statistics, result rows/modal, and HTML/JUnit reports now show HTTP round-trip time instead of total duration including pre/post script execution.

### Changed

- Version bump to 1.2.0.

## 1.1.6 - 2026-12-07

### Added

- Discovered APIs view merges CLI-written `.http-forge/inventory.json` snapshots with live source-code discovery, shows source-kind badges and full inventory provenance, and adds a source filter command.

### Fixed

- Composite suite runs no longer stop after a suite with a script error; the failing suite is reported and the remaining suites run unless `stopOnError` is set.
- HTML reports now include URL, headers, assertions, and response body for non-auth collections.

### Changed

- Version bump to 1.1.6.

## 1.1.5 - 2026-12-04

### Added

- Inline JavaScript formatting support for Monaco script editors in Request Tester, Collection Editor, Folder Editor, and Test Suite flows.
- Shared `ScriptFormatHandler` for formatting requests across webview panels.
- Documentation for warned status and formatter support.
- Refactored `buildCompositeSuite` to use the core implementation.

### Changed

- `request-execution-handler` updated for the shared formatting/runtime flow.
- Version bump to 1.1.5.

## 1.1.4 - 2026-12-03

### Added

- Stable, deterministic IDs for dynamically generated composite test suites so run history is reusable.
- Nested block labels are preserved in suite result grouping.
- `ensure-workspace --apply` overwrites `AGENTS.md`, `llms.txt`, and `http-forge-globals.d.ts`, and merges missing items into `jsconfig.json` and `lib/package.json`.
- AGENTS.md template documents `.http-forge/skills/` and `llms.txt`.
- Test Suite runs show amber warned counts and a warning suite icon when a run has warnings but no failures; the statistics export includes a Warned card.

### Changed

- Version bump to 1.1.4.

## 1.1.3 - 2026-12-02

### Added

- Script completion provider documentation and examples for `pm.vault.get(...)`.

### Changed

- Version bump to 1.1.3.

## 1.1.2 - 2026-11-30

### Changed
- Test Suite runs now execute through the shared core `SuiteExecutor`; the extension-only flow executor was removed.
- Request-level scripts, `pm.iterationData`, `pm.setNextRequest`, cookies, abort handling, and data-driven iterations now behave identically in VS Code, the CLI, and MCP.
- Removed node-level `preRequestScript`/`postResponseScript` fields; per-request scripts (including generated assertions) live in the request's own `scripts/`, and suite-level setup/teardown uses `script` nodes.
- Generated discovery suites write status assertions to the request's own post-response script.
- Final run progress reconciles to the actually executed request count instead of the pre-run estimate.

### Removed
- `preRequestScript` / `postResponseScript` properties on suite request nodes. Legacy suites migrate to adjacent `script` nodes on load/save.

### Fixed
- Suite runs execute embedded request copies and request-level scripts.
- Run progress, per-request statistics, and the HTML report stay in sync on stopped and failed runs.
- Skipped requests (`pm.execution.skipRequest()`) are reported as skipped instead of passed.

## 1.1.1 - 2026-11-28

### Added

- User guide: a test suite node reference covering `request`, `script`, `block`, `if`, `switch`, `for`, and `while` nodes, including fields, JSON examples, and usage notes.

### Changed

- Upgraded `@http-forge/core` to `^1.1.1`.
- Test Suite runs now execute through the shared core `SuiteExecutor`; the extension-only flow executor was removed. Request-level scripts, `pm.iterationData`, `pm.setNextRequest`, cookies, abort handling, and data-driven iterations now behave identically in VS Code, the CLI, and MCP.
- Removed the advanced request-node `preRequestScript`/`postResponseScript` fields from the suite model, schema, and docs. Per-request scripts (including generated assertions) live in the request's own `scripts/`; suite-level setup/teardown uses `script` nodes.

### Removed

- `preRequestScript` / `postResponseScript` properties on suite request nodes. Legacy suites are migrated to adjacent `script` nodes when loaded or saved.

### Fixed

- Suite runs execute the suite's embedded request copies and request-level scripts, so customized requests run the same way they are edited (instead of falling back to the live collection version).
- Run progress, per-request statistics, and the final report are driven by core observer events, so Results-tab rows and the HTML report stay in sync on stopped and failed runs.

- "Open Original" / "Edit request" now work for requests nested inside blocks, requests whose result collection name was missing, and light-loaded collections.
- Result rows now carry the collection name so result-context actions can resolve the source request.
- "Edit" on result rows for requests inside unexpanded external blocks now resolves the block file on demand, so the request opens with its suite slug and saves persist.
- Result rows from the non-storage fallback also include the collection name, so Edit/Open Original resolve there too.
- Suite and external-block panels reuse the injected `TestSuiteService` instead of creating extra file watchers.
- Editing a suite request now starts from the suite's embedded request copy, preserving customizations instead of overwriting them with the collection version.
- Editing an external block nested under `blocks/` resolves the correct parent suite directory.
- `pm.setNextRequest(...)` now works in suites that contain blocks, branches, or loops — including `pm.setNextRequest(null)`, which stops the run. Suite runs use one execution path, so flat and flow suites honor the same flow-control APIs.

## 1.1.0 - 2026-11-27

### Added

- **AI Features**: BYOK (Bring Your Own Key) for AI providers, inline autocomplete in script editors (Monaco + VS Code), AI debugging with env/auth diagnosis, AI mock server, AI test coverage report with heatmap, AI collection enhancement (structural suggestions + auto-apply).
- **Agent Skills**: Default skills (generate-tests, create-collection, diagnose-failure, ci-setup, create-test-suite) shipped with templates. Skills directory convention (`.http-forge/skills/`).
- **Test Suite folder management**: Create, rename, delete folders; drag-and-drop for suites and folders; multi-select run; run all in folder; composite suites; empty folder persistence.
- **MCP tools**: `list_skills`, `get_skill`, `suggest_structural_improvements`, `apply_structural_improvements`.
- **VS Code commands**: `configureAiProvider`, `testAiProvider`, `showCoverageReport`, `newTestSuiteFolder`, `renameTestSuiteFolder`, `deleteTestSuiteFolder`.
- **Test Suite storage modes**: script and block nodes can be inline or external (`scripts/*.js`, `blocks/*.block.json`). External refs resolve from `setup`, `setup.js`, or `scripts/setup.js`; external blocks load lazily on expand and open in a dedicated Test Suite panel that saves back in place. Inline script nodes use Monaco with IntelliSense.

### Changed

- Upgraded `@http-forge/core` to `^1.1.0`.
- Monaco IntelliSense enhanced with AI completion (Ctrl+Shift+Space).
- Test Suites tree view supports `canSelectMany` for multi-select.
- Saving an external block from its editor panel now refreshes the affected block node in the parent Test Suite or block panel.
- Inline script editors in Test Suites now suggest environment and global variables for `{{...}}` templates (e.g. typing `{{proper` suggests `propertyName`).
- AI Agent Guide template updated to v8 with directory-format suite storage and external script/block conventions. Run **HTTP Forge: Refresh AI Agent Guide** to update an existing `.http-forge/AGENTS.md`.

### Fixed

- External block children now render after the lazy-load response; `suiteBlockLoaded`, `suiteScriptLoaded`, and the New/Open responses are applied instead of being dropped.
- Saving an external block from its own panel now moves nested inline scripts into `scripts/*.js` and clears them from the block JSON.
- Saving a suite no longer truncates external block files that were never expanded, and inline ↔ external switches move content correctly.
- Test suite inline script editors now initialize Monaco, display the existing script, and allow editing.
- "Open Original" / "Edit request" now work for requests nested inside blocks and for light-loaded collections.
- Flow runs continue past condition-gated blocks; skipped blocks are logged with the evaluated condition.

## 1.0.9 - 2026-11-25

### Added

- Added hierarchical folder support for Test Suites: nested folders and sub-folders in the Test Suite tree view, with recursive file system watching for create/delete/rename/move/update.
- **Test Suite folder management**: Create, rename, and delete folders from the Test Suites tree view (context menu + title bar button).
- **Drag-and-drop**: Move test suites and folders between hierarchy levels in the Test Suites tree view.
- **Run Selected Test Suites**: Multi-select suites and run them as a composite suite (context menu + QuickPick command).
- **Run All Suites in Folder**: Run all suites under a folder as a composite suite.
- **Composite suite execution**: Virtual composite suites wrap multiple suites in block nodes for a single combined report.
- Test Suites tree view now supports `canSelectMany` for multi-select.
- `@http-forge/core` upgraded to `^1.0.9`.


## 1.0.8 - 2026-11-23

### Changed

- Upgraded `@http-forge/core` to `^1.0.8`.
- Monaco IntelliSense for HTTP Forge script globals in Request Tester webview.

## 1.0.7 - 2026-11-20

### Changed

- Upgraded `@http-forge/core` to `^1.0.7`, inheriting universal JSON secret bundling and caching across all secret providers.
- Monaco IntelliSense for HTTP Forge script globals (`_`, `moment`, `CryptoJS`, etc.) in the Request Tester webview.
- Fixed Monaco IntelliSense for HTTP Forge script globals (`_`, `moment`, `CryptoJS`, etc.): `noLib` was set to `true`, which disabled Monaco's JavaScript language service and prevented `addExtraLib` from registering type definitions. Changed to `noLib: false`.
- Depends on `@http-forge/core` `^1.0.7` (cache, path index, watcher improvements).

## 1.0.6 - 2026-11-18

### Changed

- Added Monaco IntelliSense for HTTP Forge script globals (`_`, `moment`, `CryptoJS`, etc.) in the Request Tester webview: type definitions from `http-forge-globals.d.ts` are now loaded from the workspace or the bundled core template and registered with Monaco via `addExtraLib`.
- Upgraded `@http-forge/core` to `^1.0.6`, inheriting the startup metadata cache for large collections on Windows.

## 1.0.5 - 2026-11-18

### Changed

- Upgraded `@http-forge/core` to `^1.0.5`, inheriting the Test Suite panel load-time performance fix (O(N²) → O(N) resolution) for large collections.

## 1.0.4 - 2026-11-16

### Added

- Context menu (Edit / Open Original) on test suite result rows, visible on focus.

### Changed

- Raised the supported minimums to VS Code 1.145.3 and Node.js 24.19.0 to align the debugger and Node inspector protocols.

### Fixed

- Collection and folder editors: added unsaved-changes confirmation (Save/Discard/Cancel) on close, plus `beforeunload` guard for the X button.
- WebSocket pre-request/post-response scripts now execute with the request's real script filenames; the webview round-trips `preRequestPath`/`postResponsePath` so breakpoints resolve to the file the user edited.
- Request context construction (`ensureRequestDefaults`) preserves script file paths, so HTTP request-level scripts also resolve breakpoints to their files.

## 1.0.3 - 2026-11-09

### Added

- Template input autocomplete for `{{variable}}`, `$dynamicVars`, and filters in Monaco editors, plain inputs, Folder Editor, Collection Editor, and Environment Editor.
- Hover values for variables in both webviews and VS Code editors.
- Script-aware completion in Request Tester, Folder Editor, and Collection Editor.
- Module opening from script editors.
- Lazy-loading and body hydration from external `body.json` files.
- `pm.iterationData` support during collection and suite runs.
- Current-value columns in Environment and Collection editors.
- **Clear Runtime Variables** command and button.
- MCP `list_documentation` and `get_documentation` tools for AI-driven doc discovery.
- Bundled key documentation in `resources/docs/user-guide/` for offline MCP access.
- `examples/scripts/` with annotated patterns (auth flow, CRUD workflow, error handling, data-driven testing).
- `.github/copilot-instructions.md` and `llms.txt` for AI tool discovery.
- AGENTS.md template now includes step-by-step recipes for generating collections, test suites, environments, and assertions.

### Fixed


- Folder-based test suite runs now hydrate requests from the live collection, including payloads stored in external `body.json` files.
- Template input autocomplete dropdown: name column now content-sized (capped at 50 chars) so the value column expands to fill the dropdown.
- Template input autocomplete: right-aligned values eliminate blank space after short values.
- Environment editor: fixed broken shared resource paths (monaco-viewer.css, monaco-viewer.js, template-input-autocomplete.js).
- Collection and folder editors: autocomplete now registers reliably (deferred registration + init handler).
- Script editor suggest widget no longer appears above the cursor (fixed `overflow: hidden` on `.script-editor-container` + `fixedOverflowWidgets`).

- `pm.iterationData` is now populated during collection and suite runs in the Test Suite panel.
- Environment and Collection editors now show a Current value column for runtime values.
- Added the **Clear Runtime Variables** command and button.

### Changed

- Upgraded `@http-forge/core` dependency to `^1.0.3`.
- AGENTS.md template extracted to `templates/AGENTS.md` (reduced bundle size by ~26 KB).
- AGENTS.md template optimized for AI (264 lines, down from 574).
- `ensureForgeWorkspaceFiles` now auto-generates `.github/copilot-instructions.md` and `llms.txt` in user projects.

- Renamed suite run options for clarity: `readFromSharedSession` → `loadPersistedEnvironmentValues`, `writeToSharedSession` → `usePersistentCookieJar`.
- Updated variable documentation for static vs runtime variables, precedence, `.local.json`, and persistence.

## 1.0.2 - 2026-11-09

### Fixed

- Request execution now hydrates lazy-loaded request bodies before sending, including body content stored in external `body.json` files. This applies to the Request Tester, collection runs, test suite runs, and MCP execution.
- Custom module files and their local dependencies are now refreshed at the start of each run, so edited modules are picked up on the next run without reloading VS Code.
- Collection and test suite documentation now describe external `body.json` storage and on-demand hydration.

### Changed

- Upgraded `@http-forge/core` dependency to `^1.0.2`.

## 1.0.1 - 2026-10-29

### Changed

- Documentation: quickstart now uses `http-forge launch --examples` to clone and open the sample workspace.

## 1.0.0 - 2026-10-29

### Added

- **1.0.0 release** — Full API testing platform: Request Tester, collections, test suites, AI features, MCP server, WebSocket/Socket.IO support, OpenAPI import/export, and API discovery. `@http-forge/core` is open source (MIT).
- **`generate-collection` command** — generate requests from discovered backend endpoints (no suite). Also available as `discover --generate-collection`.
- **`generate-ai-agent` / `generate-ai-config` commands** — create AI agent guide and thin pointer files for Claude, Copilot, OpenCode, Cursor.
- **Getting started guide** — `docs/user-guide/getting-started.md` with 60-second walkthrough.
- **CONTRIBUTING.md** — development workflow and coding conventions.
- **Issue templates** — bug report and feature request templates.
- **Unified notice system** — all in-app notices now live in `resources/notices.json` with a JSON schema (`notices.schema.json`). Activation and execution-triggered notices are handled by a single mechanism. `statusBar` and `repromptOnDismiss` behavior is derived from `thresholds` (multiple = re-prompt, single = permanent).
- **Marketplace SEO** — updated description to lead with "Free Postman/Bruno/Thunder Client alternative."

### Fixed

- **GraphQL introspection 415/400 errors** — `GraphQLHandler` now resolves `{{variable}}` placeholders in URL and headers before introspection, and `Content-Type`/`Accept` headers always take precedence over user-supplied values.

### Changed

- **Core dependency** — upgraded to `@http-forge/core` ^1.0.0.

## 0.17.2 - 2026-10-28

### Added

- **`@http-forge` chat participant** — registered in GitHub Copilot Chat; reads `.http-forge/AGENTS.md` as its knowledge base and routes commands (suggest assertions, design API, discover, generate, run, analyze).
- **Monaco highlighting in the WebSocket composer** — message payload editor uses Monaco with language switching for JSON, XML, HTML, and text.
- **Monaco composer sizing** — minimum height so payloads are visible.
- **Persistent frame history** — frames persist with the request; "Load history" button restores them.
- **Interactive WebSocket scripts** — pre-request scripts run before connect; post-response scripts/tests run after disconnect.
- **Socket.IO handshake options** — namespace, auth payload, transport selection (WebSocket/polling).
- **Socket.IO client versions** — target 2.x, 3.x, or 4.x servers.

## 0.17.1 - 2026-10-27

### Changed

- **Display name and description formatting** — updated extension display name and description.
- **Core dependency** — upgraded to `@http-forge/core` ^0.7.1.

## 0.17.0 - 2026-10-26

### Added

- **WebSocket and Socket.IO Request Tester** — the request-type selector now offers HTTP, WebSocket, and Socket.IO, and all three can live in the same collection. Raw WebSocket and Socket.IO share saved messages, text/binary frames (Base64/hex), JSON/XML/HTML formatting, and a frame inspector with search, direction filter, wrap, hexdump, diff, copy, and save. Socket.IO adds event listeners, event/args/ack composition, and acknowledgement display. New per-request settings cover handshake timeout, maximum message size, subprotocols, reconnect attempts/interval, and the Socket.IO handshake path.
- **Headless WebSocket runs** — raw WebSocket requests now execute in the collection runner, suite executor, CLI, and MCP. A run sends saved messages, collects inbound frames for a configurable response wait, and runs pre-request/post-response scripts and `pm.test` assertions against a JSON transcript (`pm.response.code === 101`). Text and Base64/hex binary frames are preserved. New per-request setting: "Response Wait After Sending" (default 1000 ms; 0 closes immediately).
- **Headless Socket.IO runs** — Socket.IO requests now execute in the collection runner, suite executor, CLI, and MCP as well. Emits, arguments, acknowledgements, and inbound events are captured in the same JSON transcript (`pm.response.code === 101`), so mixed HTTP / WebSocket / Socket.IO collections can run end-to-end.
- **Interactive WebSocket scripts** — the Request Tester now runs pre-request scripts before connecting and post-response scripts/tests after disconnect, reporting results in the script results panel.
- **Socket.IO handshake options** — Socket.IO requests now support namespace, auth payload, and transport selection (WebSocket / polling) in both the Request Tester and headless runs. Raw WebSocket handshake cookies are captured into the collection cookie jar.
- **Socket.IO client versions** — the Request Tester can target Socket.IO 2.x, 3.x, or 4.x servers (polling is used automatically for 2.x/3.x).
- **Monaco highlighting in the WebSocket composer** — the message payload editor now uses Monaco with language switching for JSON, XML, HTML, and text.
- **Monaco composer sizing** — the WebSocket message editor now has a minimum height so payloads are visible.
- **Dedicated creation actions** — `HTTP Forge: New WebSocket Request` and `HTTP Forge: New Socket.IO Request`.

### Notes

- The bundled Socket.IO client is v4; it can connect to v2/v3 servers when polling transport is enabled.
- Monaco highlighting in the message composer requires a browser Monaco instance; falls back to a plain textarea if unavailable.

## 0.16.42 - 2026-10-15

### Fixed

- **Legacy jest suite green for the first time** — `importRequest.test.ts` never ran (missing `@jest/globals` import, then an ESM-only `uuid` that CJS ts-jest cannot require). It now imports test functions explicitly like its sibling, and `jest.config.js` maps `uuid` to a deterministic `__mocks__/uuid.js` stub covering both the top-level and the nested copy under `@http-forge/core`. Both suites pass (3 tests).

### Changed

- **Dev-dependency majors to clear audit highs** — `jest` 29→30, `ts-jest` 29.0→29.4 (Jest 30-compatible), `@mermaid-js/mermaid-cli` 11→12. Audit went 38 → 0 vulnerabilities.
- **Transitive overrides clear the remaining audit findings** — `katex` pinned to `^0.18.10` under `@mermaid-js/mermaid-cli` (drops the vulnerable 0.16.x copy; matches the version mermaid already used) and `js-yaml` pinned to `^4.1.0` (drops the vulnerable v3 chain `js-yaml@3 → argparse@1 → sprintf-js@1` used by `@istanbuljs/load-nyc-config`; `load()` is the safe API in both v3 and v4). Verified with `jest --coverage`, `tsc --noEmit`, `build:dev`, and a real mermaid render.

## 0.16.41 - 2026-10-14

### Added

- **QA Check API command** — new `HTTP Forge: QA Check API (Discover, Generate, Run, Report)` palette command: pick a collection, point at a backend project and a running server (or dry-run the plan), optionally add Copilot-written assertion suggestions, then review the per-endpoint report in the HTTP Forge QA output channel with one-click JSON report save. Reruns reuse existing requests; nothing is duplicated.

### Changed

- **Upgraded `@http-forge/core` to `^0.6.40`** — collections now load lazily: the tree/activation reads metadata only, while bodies, scripts, schemas, and `doc.md` load on demand when a request is opened, executed, or inspected. Large workspaces should activate and refresh noticeably faster with no behavior change; saves and metadata-only updates can no longer clobber heavy files.

### Fixed

- **Request Tester panel compile error** — the on-demand AI handler now implements `IMessageHandler` with narrow service types instead of an invalid cast, so the extension typechecks cleanly again.
- **Collection env scan hydration** — the AI environment-variable scan now receives the collection service, so request bodies and docs are included in the scan input.

## 0.16.39 - 2026-09-22

### Added

- **Environment current-values UI** — script-set variables (`pm.environment.set()`) are now visible and manageable without writing scripts: the Environment editor marks overridden rows with the live current value, a ↩ revert button per row, and a **Reset current values** toolbar button (Postman's "Reset All"). New `HTTP Forge: Reset Environment Current Values` palette command with environment picker + confirm. Overridden rows are read-only and excluded from file saves so session tokens never leak into committed files. Also fixed quote-escaping in the editor's inputs (values containing `"` no longer truncate).
- **Refresh AI Agent Guide** — new `HTTP Forge: Refresh AI Agent Guide` command-palette command (`httpForge.refreshAgentsMd`) for the versioned `.http-forge/AGENTS.md` guide. Shows the current/latest guide versions, confirms before replacing, and backs the existing file up to `AGENTS.md.bak`. A one-time warning at activation offers the same refresh when the guide predates the template.

### Fixed

- **Run Performance Test now executes 100 iterations** — `TestSuiteService.createTempSuiteFromRequest` wraps the request in a `for` node (`hf.variables.set("__i",0)` / `hf.variables.get("__i") < 100` / `hf.variables.set("__i", hf.variables.get("__i")+1)`, `maxIterations: 100`). The extension's `FlowRunExecutor` previously only exposed `pm` in condition expressions, so `hf.variables.get("__i") < 100` evaluated to `undefined` and the suite completed with `0 passed, 0 failed, for-loop-exit completedLoops=0`. The executor now exposes `pm`/`ctx`/`hf` identically (parity with core `SuiteExecutor`); loop logging now reports `__i` (with `i` fallback) for accurate diagnostics.
- **Suite-run environment refresh** — `SuiteRunHandler.startRun` now reloads the latest env/global files before a run and resolves variables from the effective `environmentId`, avoiding stale globals when `environments/_global.local.json` changed since the last load.

### Changed

- **Flow alias parity documented** — `docs/user-guide/scripts-assertions.md`, `docs/user-guide/extension.md`, `docs/user-guide/postman-compatibility.md`, and `docs/user-guide/test-suites.md` now state that `pm`/`ctx`/`hf` are interchangeable in both script bodies and `if`/`switch`/`for`/`while` condition expressions (`agl` remains aliased for backward compatibility). Performance-test docs now detail `init`/`condition`/`update`/`maxIterations` and a troubleshooting note for pre-0.16.38 `hf` conditions.

## 0.16.37 - 2026-08-12

### Changed

- **Documentation refreshed for the current platform** — the main README now highlights the latest source-driven discovery flow, workflow generation, drift-aware regeneration, and AI-led API design capabilities already shipped in the extension.
- **Feature positioning aligned with the HTTP Forge family** — docs now better explain how the VS Code extension, CLI, core runtime, and AI/MCP surfaces work together for daily API work and CI automation.

## 0.16.31 - 2026-07-22

### Added

- **Dynamic HTML report filename** — suite run reports are now named `report-<env>-<yyyy-MM-dd>-HH-mm.html` (spaces in env name replaced with `_`) instead of the generic `report.html`, making it easy to identify which environment and time a report belongs to.
- **Export HTML report — auto-regenerate if missing** — clicking **Export HTML** in the Results tab now checks whether the report file still exists on disk. If it has been deleted or never generated, it regenerates automatically from the persisted run data before opening.
- **Export JUnit XML** — the **Export JSON** button in the Results tab is now **Export JUnit XML**. It uses the existing `JUnitReportGenerator` from `@http-forge/core` (reads persisted run artifacts) and saves a standards-compliant `junit.xml` with `<testsuites>`, `<testsuite>` (including a `<properties>` block with environment, run ID, config), `<testcase>`, `<failure>`, `<error>`, `<skipped>`, and `<system-out>` elements.
- **Statistics tab → Export Report generates HTML** — clicking **Export Report** in the Statistics tab now generates a self-contained HTML file with summary cards, per-request response-time table (min/avg/P95/P99/max), and error summary, instead of exporting raw JSON.
- **Fix Errors with GitHub Copilot Chat** — the Test Suite panel can now open Copilot Chat with a structured failure-analysis prompt built from the current run. The generated prompt is shown for review and edits before the chat opens. When `run-summary.md` is available it is attached directly; otherwise HTTP Forge falls back to an inline summary of failed requests.
- **Performance test command** — new **Run Performance Test** context menu item on each request in the Collections tree. Opens a pre-built temporary Test Suite with the request wrapped in a `for` loop node (100 iterations using `hf.variables`) so users can prepend login/auth steps before the loop if needed. The iteration count and loop condition are editable in the flow editor.
- **Cross-collection drag-and-drop** — requests and folders can now be dragged between collections. Dropping on a different collection shows a **Move / Copy** quick-pick: Move removes the item from the source collection; Copy duplicates it (preserving all request fields and nested folder structure) while keeping the original.
- **Consistent Move/Copy for same-collection drag-and-drop** — the same **Move / Copy** quick-pick now appears for drops within the same collection, making the behavior identical whether dragging inside or across collections.
- **`@http-forge/core` upgraded to 0.6.30** — picks up dynamic report filenames, JUnit `<properties>` block, `createTempSuiteFromRequest`, and all proxy improvements.

### Changed

- **Folder-run documentation clarified** — docs now explain how folder names containing `/` are displayed and referenced in user-facing paths, using ` / ` between folder levels (for example `agl-page-composition / TRAY/EPG / AVS5-5304 - TRAY/EPG`).

## 0.16.30 - 2026-07-22

### Added

- **HTTP/HTTPS proxy support** — requests are now routed through a configured proxy with no extra npm packages. Set `proxy.http` and/or `proxy.https` in `.http-forge/http-forge.config.json` to enable. HTTPS proxying uses a native CONNECT tunnel (TCP → proxy → TLS upgrade). HTTP proxying rewrites the request path to an absolute URI as required by HTTP/1.1 proxies.
- **Proxy authentication** — embed credentials directly in the proxy URL (`http://user:pass@proxy.corp.com:8080`); a `Proxy-Authorization: Basic ...` header is added automatically on CONNECT.
- **Proxy bypass list** — `proxy.bypass` accepts an array of host patterns (exact: `api.local`, wildcard: `*.corp.example.com`, catch-all: `*`) that skip the proxy and connect directly.
- **Live proxy reload** — changing `proxy` in `http-forge.config.json` and saving takes effect immediately for the next request with no VS Code restart required.

## 0.16.28 - 2026-07-21

### Added

- **Configurable HTML report body embedding** — new `runner.report` config section with `maxBodyChars` (default 100 000) and `embedBodies` (`"all"`, `"failed"`, `"none"`; default `"failed"`). Large response bodies are truncated in the report to prevent multi-GB HTML files that hang the extension host. Full bodies remain in the on-disk result files.

### Changed

- **`@http-forge/core` upgraded to 0.6.28** — picks up live-reload TLS certificates, HTML report body truncation, Postman import hardening, file-watcher rewrite, and the request-body method restriction removal.

### Fixed

- **Request body now allowed for all HTTP methods** — the body editor is no longer disabled for GET, HEAD, DELETE, OPTIONS, or TRACE requests. Previously only POST, PUT, and PATCH could include a body, which blocked legitimate use cases like Elasticsearch `GET _search` with a JSON body. The editor remains fully editable regardless of the selected method, matching Postman behavior and RFC 9110 which does not forbid request bodies on any method.

## 0.16.26 - 2026-07-17

### Added

- **`execution-only` MCP tool mode** — new `toolMode` value that exposes only the ~20 tools that require the HTTP Forge runtime (run, poll results, AI analysis). Discovery and collection-management tools are omitted because AI agents with file-system access can read and write the plain-JSON collection files directly, saving 60–70 % of tool-list token overhead.
- **Auto-detection of `execution-only` mode** — when `toolMode` is `"auto"` and the workspace contains `.http-forge/AGENTS.md` (written automatically on first launch), the server switches to `execution-only` instead of `drilldown`, with no manual configuration needed.
- **AGENTS.md auto-generated on workspace init** — `.http-forge/AGENTS.md` is written the first time a workspace is opened. It teaches AI assistants the folder layout, JSON schema URLs, and a decision tree for when to use direct file editing vs CLI vs MCP tools.
- **JSON Schema files for environment and suite files** — new schema resources:
  - `resources/environment.schema.json` — per-environment `{env}.json` files
  - `resources/global-environment.schema.json` — `_global.json`
  - `resources/suite.schema.json` — `*.suite.json` with all control-flow node types
- **`jsonValidation` entries for new schemas** — VS Code now provides IntelliSense and validation when editing environment and suite files.
- **`$schema` field in all generated collection files** — `request.json`, `collection.json`, `folder.json`, `{env}.json`, `_global.json`, and `*.suite.json` now include a `$schema` URL pointing to the GitHub raw schema. AI tools outside VS Code can locate the schema without needing the extension.
- **MCP response body truncation** — run tool results (`run_request`, `run_collection`, `run_folder`, `run_suite`) now truncate response bodies at 4 KB by default, returning a `{ _truncated, excerpt, totalLength, hint }` envelope. Pass `include: ["fullBody"]` to disable truncation. Pass `include: ["report"]` on collection/suite/folder runs to generate an HTML report with full details.
- **Skipped assertion tracking** — `pm.test.skip()` assertions are now tracked through the full pipeline: storage (`as` field in `ResultSummary`), HTML report (Skipped Tests tab, `⊘` icon), and JUnit XML (`<skipped/>` element and `skipped="N"` attributes).
- **HTML report redesign** — the self-contained HTML report now includes: Summary tab (stats cards, timing, pass rate), Total Requests tab (expandable, filterable), Failed Tests tab (grouped, collapsed assertions), Skipped Tests tab, Per-Request Stats tab (assertion-based P50/P90/P99), and Timeline tab.

### Changed

- **MCP body truncation applied at the MCP layer only** — CLI and SDK consumers (`runRequest`, `runCollection`, `runSuite`) continue to receive full response bodies. Truncation applies only when results are returned through the MCP tool interface.
- **`toolMode` values** — the `McpToolMode` type now accepts `"flat"`, `"drilldown"`, `"auto"`, and `"execution-only"`.

### Fixed

- **URL builder trailing slash stripping removed** — requests with trailing slashes in the URL path (e.g. `DELETE /favorites/`) are now sent exactly as configured. The previous behavior stripped trailing slashes unconditionally.

## 0.16.20 - 2026-07-15

### Added

- **Flow-first Test Suite editor and execution model** — suites can now be authored as node graphs (`suite.nodes`) with support for:
  - `request`, `script`, `if`, `switch`, `for`, `while`, and `block` nodes
  - hierarchical branch editing with inline controls and drag/drop ordering
  - flow-aware execution traversal instead of flat request-index execution
- **Suite file management from the Test Suite panel** — added suite file operations (open/create/rename/duplicate/delete) via panel actions backed by dedicated handlers.
- **Flow example suite asset** — added a showcase flow suite demonstrating branching/loop patterns.
- **TLS configuration surface expanded in extension schemas** — request/config schema support now includes richer TLS and certificate mapping fields (including host-based certificate definitions).

### Changed


- **Suite run progress totals now use simple estimation with live refinement** for flow-heavy suites:
  - initial totals are estimated from enabled flow nodes (`if`, `switch`, `for`, `while`, `block`, `request`)
  - totals are reduced at runtime when actual branch/loop paths are known
  - progress `current` remains exact while progress `total` converges toward actual execution count
- **Test Suite progress bar rendering now uses authoritative run counts** and displays pass/fail/remaining segments proportionally.
- **Test Suite webview script loading switched to module entry (`modules/main.js`)** with matching CSP updates to avoid stale/broken generated-bundle drift during iterative UI work.
- **Docs updated to explain estimation semantics and convergence behavior** in the suite user guide and README.
- **Configuration docs now show the full current default surface** — user guides now consistently document the canonical `.http-forge/http-forge.config.json` path plus default `request.tls`, `request.certificates`, `restClientExport`, `mcp.port`, and `secrets.providers` fields.
- **Test Suite UI moved from flat request-list interaction to flow-node interaction**:
  - left panel now represents executable flow hierarchy
  - legacy request-list bulk selection behavior was removed from primary editing flow
- **Suite persistence is now nodes-first**:
  - save/build paths persist `nodes` as source of truth
  - load paths normalize legacy `requests` suites into node format for compatibility
- **Run orchestration and progress counting are flow-aware**:
  - request counting now walks enabled request nodes recursively
  - run handlers traverse nodes recursively with branch/loop evaluation semantics
- **Request statistics grouping/keying improved** — statistics now use stable request keys instead of name-only matching, preventing collisions for similarly named requests.
- **Flow editor UX polish**:
  - `if`/`switch` branch lifecycle controls now include add/remove actions for optional branches (`elseif`, `else`, `default`)
  - adding non-request nodes now opens the edit modal immediately
  - request summaries decode encoded path segments for readability
- **Results/Statistics views simplified to rely on payload metadata** rather than reconstructing request identity from legacy suite request arrays.
- **Documentation refreshed across README and user guides** to describe flow-first suite behavior, configuration updates, and related UX/runtime expectations.

### Fixed

- **Postman cookie-jar documentation drift** — docs now describe the supported callback API surface more accurately, including `unset()` and URL / `pm.request.url` inputs for `pm.cookies.jar()` methods.
- **Flow summary truncation behavior** — request path summaries are no longer hard-truncated in JavaScript; clipping now follows actual layout constraints.
- **Editing/lookup reliability in flow suites** — request edit/open-original/reset flows now resolve requests from node graph context rather than relying on stale flat-list assumptions.
- **Legacy suite compatibility gaps** — legacy suites with only `requests` are now normalized for flow editing/execution and saved without reintroducing old-model drift.

## 0.16.18 - 2026-07-10

### Fixed

- **Legacy workspace data remains visible after upgrade (no-config case)** — projects without `.http-forge/http-forge.config.json` now keep existing collections/history/results discoverable when data exists in historical paths:
  - collections: `./http-forge-assets`
  - cache: `./.http-forge-cache/{histories,results}`
- **Config-first behavior preserved** — if a config file exists, configured paths are still used as the source of truth.


## 0.16.16 - 2026-07-10

### Changed

- **Project layout conventions finalized under `.http-forge/`** — docs and runtime-facing guidance now consistently use:
  - config: `.http-forge/http-forge.config.json`
  - assets: `.http-forge/assets`
  - cache: `.http-forge/.cache`
- **MCP report-serving cache fallback aligned** — server-side fallback resolution now matches the `.http-forge/.cache` convention.
- **Script module-loader guidance updated** — error/help text now points to `.http-forge/assets/modules` for custom script modules.

## 0.16.15 - 2026-07-08

### Changed

- **MCP server port source of truth moved to project config** — the extension now resolves the embedded MCP server port from `http-forge.config.json` (`mcp.port`, default `3100`) instead of `httpForge.mcpServer.port` in VS Code settings.
- **VS Code settings surface simplified** — `httpForge.mcpServer.port` has been removed from extension settings; `httpForge.mcpServer.autoStart` remains as a user/machine preference.
- **MCP documentation updated for config-first behavior** — user guides now document `mcp.port` in project config as the shared team setting and keep auto-start documented as a local VS Code preference.

## 0.16.12 - 2026-07-06

### Changed

- **README family-first positioning** — replaced the top architecture-focused section with a clearer **HTTP Forge Family** overview so users can quickly understand each component and where to start.
- **Family component ordering updated** — user-facing components are listed first; internal/wrapper components are listed lower for better discoverability.
- **Family table now links to component repositories** — each component in the README table links directly to its GitHub repo.
- **Architecture diagram updated** (`resources/architecture.mmd` + regenerated `resources/architecture.png`) to explicitly include:
  - `@http-forge/codegen`
  - `@http-forge/playwright`
  - generated Playwright API test flow from codegen/runtime

## 0.16.11 - 2026-07-05

### Changed

- **README repositioned for discoverability** — the top of the project README now leads with a clearer product promise, stronger alternative-search language, and a simpler architecture story focused on Git-native API workflows.
- **OpenAPI reuse messaging clarified** — documentation now makes it explicit that imported/exported OpenAPI contracts can be reused for documentation, QA, automation, and downstream tooling.
- **Architecture diagram simplified** — the main diagram now explains HTTP Forge as one platform with a VS Code UI, runtime core, CLI/codegen, and MCP server capabilities rather than presenting the stack as disconnected products.
- **OpenAPI metadata round-trip preservation in Request Tester save flows** — request save/create/update paths now preserve and forward extended metadata fields:
  - `operationId`, `summary`, `tags`, `examples`, `responses`, `security`
  - Existing schema/doc fields (`responseSchema`, `bodySchema`, `doc`) remain preserved

- **Panel merge behavior updated** — when merging generated Spring requests with saved requests, metadata fields are now merged using saved values as precedence, preventing metadata loss during repeated edits.

### Fixed

- **Metadata loss when saving Spring-discovered endpoints** — previously, only legacy metadata (`description`, `deprecated`, schemas) survived the save pipeline. Extended OpenAPI metadata now remains intact across `saveRequestToCollection`, `createRequestWithData`, and `updateRequest` command flows.

## 0.16.10 - 2026-07-03

### Added

- **Request Tester — Split/Stack layout modes** — new layout toggle buttons in the request panel header allow switching between:
  - **Split mode** — request section and response section displayed side-by-side with a draggable divider for resizing
  - **Stack mode** — request section above response section with a draggable divider for vertical resizing
  - Layout preference is persisted across sessions

- **Tab wrapping in split mode** — when the request or response panes are narrow, tab bars automatically wrap to multiple lines so all tabs remain visible without horizontal scrolling. Tab size is reduced in split mode to fit more tabs per line.

### Fixed

- **Collection item duplication** — creating a new folder or request in a collection no longer produces duplicate items in the collection tree. The issue occurred when `createFolder()` and `createRequest()` did not synchronize the in-memory collection cache after persisting to disk, causing the file watcher reload to add the item twice. Now both methods reload and sync the collection immediately after save.

## 0.16.7 - 2026-07-02

### Added

- **Marketplace review prompt** — after 10 and 50 successful request executions, HTTP Forge shows a single non-intrusive notification asking users to leave a Marketplace review. Dismissing with "No Thanks" defers to the next threshold; clicking "Leave a Review" stops future prompts permanently. State persists in `globalState` across restarts.

### Fixed

- **MCP `run_folder` fails for folders whose names contain `/`** — the MCP server now encodes `/` inside folder names as `%2F` in internal path strings, making the path separator unambiguous. All path-building sites (`flattenRequests`, `enumerateFolders`, `flattenCollection`, `resolveFolderRef`, `extractRequestsFromCollection`) are consistent. Display output (`list_folders`, `list_requests`, `search_requests`) decodes back to human-readable ` / ` separators.
- **`delete_folder`, `create_request`, `reorder_collection_items` MCP tools use wrong folder when name contains `/`** — replaced `split('/').pop()` tree walk with `findFolderById` (ID-based lookup via `enumerateFolders`). No path parsing involved.
- **Collection-level post-response response-time threshold** raised from 15 s to 30 s to accommodate real-world redirect and slow-network scenarios.
- **HTTP Forge Showcase collection** — fixed 15 missing environment variables in the `demo` environment, corrected GraphQLZero mutation body (removed invalid `userId` field, added missing `body.graphql` file), fixed filter-pipe expressions in `body.json` to use single-quoted string arguments, and made tests resilient to external service instability (httpbin.org 502, restful-api.dev rate limits, dummyjson clock skew).

## 0.16.5 - 2026-06-30

### Added

- **GitHub Copilot integration** — all AI features use your active Copilot subscription. No API keys or external LLM configuration required.

- **Generate Collection from curl (AI)** — Command Palette → `HTTP Forge: Generate Collection from curl (AI)`: paste a curl command and HTTP Forge scaffolds a collection with method, URL, headers, query params, and body already filled in.

- **Enhance Collection with AI** — fills in realistic example request bodies and `pm.test()` assertion scripts for every request in a collection. Offered as an optional step during **Import Collection** (Postman JSON) and **Import OpenAPI Spec** flows; requests that already have both a body and a test script are skipped.

- **Suggest Env Variables (AI)** — scans every header, query param, URL segment, and request body for hardcoded values (API keys, tokens, base URLs, tenant IDs) and proposes `{{ENV_VAR}}` replacements. Applied replacements update the collection in place and write the original values to the active environment. Available from:
  - Collection Editor → **Overview** tab → **✨ Suggest Environment Variables**
  - Collections tree → right-click a collection → **Suggest Env Variables (AI)**
  - Command Palette → `HTTP Forge: Suggest Env Variables (AI)`
  - A heuristic (non-Copilot) mode is also available via the CLI `suggest-env` command

- **Request Tester — AI toolbar** — the following AI actions are available in every open request panel:
  - **✨ Scan** (toolbar button next to the URL) — detects hardcoded values in the current request that should become environment variables; results appear inline below the request line
  - **✨ Generate body** (Body tab ✨ button) — describe the payload in plain English and Copilot writes the JSON body
  - **✨ Generate with AI** (Scripts tab) — both the pre-request and post-response editors have a ✨ button; describe what the script should do and Copilot writes it
  - **✨ Enhance with AI** (response suggestion banner) — after a response, HTTP Forge auto-suggests `pm.test()` snippets when no assertions exist; clicking Enhance sends them to Copilot for smarter, context-aware rewrites

- **Response AI toolbar** — appears above the response body after every request:

  | Button | What it does |
  |---|---|
  | **✨ Explain** | Plain-English explanation of the response — status, headers, body fields |
  | **📋 Contract Tests** | Generates `pm.test()` assertions for every field in the response JSON |
  | **⬆ Extract Vars** | Extracts response fields to environment variables via `pm.environment.set()` scripts |
  | **{ } TS Types** | Generates TypeScript interfaces from the response JSON |
  | **↔ Compare** | Diffs the current response against the previous response for the same endpoint |
  | **💬 Chat** | Opens the embedded AI chat panel |

- **💬 AI Assistant chat panel** — a persistent, multi-turn chat scoped to the current request and response. Every message is sent to GitHub Copilot with an automatic context preamble: request endpoint (`METHOD URL`), last response status, `Content-Type`, and response body (first 800 characters). Chat history is preserved within the session and can be cleared with the 🗑 button.

- **7 gap-closure agentic MCP tools** (via `@http-forge/core` 0.8) — complete the AI testing lifecycle via the MCP server:
  - **`analyze_coverage`** / **`ai_analyze_coverage`** — report assertion coverage per request and compare against an OpenAPI spec to surface untested paths and methods
  - **`generate_request_from_intent`** — take a natural-language description and guide the agent to scaffold the matching request + test script
  - **`validate_against_spec`** — cross-reference a collection against an OpenAPI spec; returns untested operations, requests without assertions, and requests absent from the spec
  - **`generate_scenarios`** — produce negative/edge-case variants for an existing request (400/401/403/404/boundary inputs); supports paginated output for large collections
  - **`heal_assertions`** — given a run id and request name, return the broken test script and last response with instructions to rewrite and re-apply the assertions
  - **`generate_iteration_data`** — extract `{{variable}}` placeholders from a request and return instructions to produce N varied test-data rows for iteration runs

### Fixed

- **`workspaceFolder` missing from `callGeneric` services** — `validate_against_spec`, `analyze_coverage`, and `scaffold_collection_from_openapi` now correctly resolve relative spec paths in the extension host context.
- **Stale `requestFilter` field removed from `runCollection` calls** in `mcp-executor.ts` — the field does not exist in `RunCollectionOptions`; folder scoping correctly uses the existing `folderPath` field.

## 0.16.1 - 2026-06-26

### Added

- **Request History (Git) view** — a new sidebar panel in the HTTP Forge activity
  bar shows the full `git log` for any request's on-disk `request.json` file.
  Right-click any request in the Collections tree → **Show Request Git History**.
  - Each entry shows the commit hash, author, date, and message.
  - **View Diff** command (click a commit or right-click → *View Request Diff at Commit*)
    opens VS Code's built-in diff editor with the before/after content.
  - **Revert to Commit** command restores the file to a selected commit via
    `git checkout <hash> -- request.json` with a confirmation modal; the
    Collections tree refreshes automatically.
  - Requires the workspace to be inside a Git repository with `git` on `$PATH`.

- **3 AI-native MCP tools** (via `@http-forge/core` 0.7):
  - **`scaffold_collection_from_openapi`** — import an OpenAPI 3.0 spec (JSON or
    YAML) from a path and scaffold a complete collection + optional environment
    in one agent call.
  - **`suggest_assertions`** — analyse the most recent run results for a request
    and return ready-to-paste `pm.test()` snippets (status code, response time,
    Content-Type, JSON field presence).
  - **`explain_failure`** — given a run id and request name, return the full
    request/response context, all assertion results, and a plain-English
    diagnosis with suggested fixes.

- **`get_request` MCP tool** — retrieves the full definition of a saved request
  (URL, method, headers, body, auth, and pre-request/post-response scripts) in
  one call. Use before `update_request` or `set_request_script` to read current
  values without calling `list_requests` + `get_request_script` separately.

- **`cancel_run` MCP tool** — requests cancellation of an in-progress async run.
  The currently-executing HTTP request completes; all remaining requests in the
  run are skipped. Run status changes to `"cancelled"`.

- **MCP tool annotations** — all 48 generic MCP tools now declare MCP 2025-11
  `annotations` (`readOnlyHint`, `destructiveHint`, `idempotentHint`,
  `openWorldHint`). AI clients that support the annotations spec can now make
  smarter decisions about when to confirm destructive operations.

- **Richer error messages** — `request not found` and `suite not found` errors
  now include a list of available names and a hint to call `list_requests` /
  `list_suites`.

- **Creation hints** — `create_collection`, `create_request`, and `create_suite`
  responses now include a `hint` field suggesting the next logical action.

### Changed

- **MCP tool count raised to ~53** (was ~47 in 0.16.0) with the three new
  AI-native tools added to both the extension's MCP server and the core runtime.

## 0.16.0 - 2026-06-25

### Added

- **27 new MCP management tools** — AI agents (Claude, Copilot) can now author
  and manage collections, suites, and environments without touching JSON files:

  *Collection management:* `create_collection`, `rename_collection`,
  `delete_collection`, `duplicate_collection`, `create_folder`, `delete_folder`,
  `create_request`, `update_request`, `delete_request`, `get_request_script`,
  `set_request_script`, `reorder_collection_items`

  *Suite management:* `list_suites`, `get_suite`, `create_suite`,
  `update_suite_config`, `add_suite_requests`, `remove_suite_request`,
  `reorder_suite_requests`, `duplicate_suite`, `delete_suite`

  *Environment management:* `list_environments`, `get_environment_variables`,
  `select_environment`, `create_environment`, `delete_environment`,
  `set_environment_variable`, `unset_environment_variable`, `set_global_variable`,
  `get_globals`

- **`set_environment_variable` now accepts a `scope` parameter**: `"session"`
  (default, in-memory) or `"permanent"` (writes the variable to the environment
  JSON file on disk, surviving restarts).

- **`set_global_variable` now accepts a `scope` parameter**: `"session"` keeps
  the value in-memory; `"permanent"` writes it to `_global.json`.

### Changed

- **`toolPageSize` default raised from 150 to 200**: better out-of-the-box
  coverage for the average workspace without configuration.

### Internal

- **`McpExecutor.callGeneric` consolidated**: the 700-line per-tool dispatch
  table is replaced by a ~20-line delegation to `dispatchGenericTool` from
  `@http-forge/core`. Both MCP servers (extension + core standalone) now share
  a single implementation, eliminating all duplication.

- **`CACHE_BUSTING_TOOLS` moved to `mcp-dispatcher.ts`** in core and exported,
  so both servers invalidate the tool-list cache after the same set of
  write-operation tools without duplicating the list.

## 0.15.3 - 2026-06-25

### Changed

- **Extension MCP server now runs fully in-process**: the VS Code extension no
  longer delegates to the core's standalone `createMcpRuntime`. Instead it uses
  its own `McpServerService` / `McpToolRegistry` / `McpExecutor` stack, which
  are wired directly to the already-loaded in-memory services. Collections and
  environments are always current (no file re-reads), startup is instant, and
  there is zero disk I/O on every `tools/list` or `tools/call` request.

### Fixed

- **MCP server accepts `POST /mcp`** in addition to `POST /`, so standard MCP
  clients that post to the `/mcp` path (e.g. Claude Desktop with a path-qualified
  URL) work without any extra configuration.

- **MCP server body size limit** (1 MB): oversized request bodies now receive a
  JSON-RPC `-32700` error rather than being buffered indefinitely.

- **MCP report path traversal hardened**: the `/report?path=` handler now uses
  `path.resolve()` + `startsWith(allowedBase)` to validate the requested path,
  replacing the previous weaker `includes('.http-forge-cache')` check.

## 0.15.2 - 2026-06-24

### Changed

- **MCP default `toolMode` changed from `"flat"` to `"auto"`**: the server now
  automatically switches to drill-down once the request-tool count exceeds
  `drilldownThreshold` (default `100`). Small workspaces continue to use flat mode;
  larger ones get the compact generic tool set without any configuration needed.

- **MCP config defaults tightened**:
  - `maxRequestsPerCall`: `50` → `500` (better default for real-world suites)
  - `drilldownThreshold`: `200` → `100` (AI tool-selection quality degrades above ~100 tools)
  - `toolPageSize`: new field, default `150` (covers flat-mode tool list in one page)

- **MCP config values are now clamped to safe ranges** in `getMcpConfig()`:
  - `drilldownThreshold`: min 10, max 500
  - `toolPageSize`: min 10, max 1000 (`0` passes through as "no pagination")
  - `maxRequestsPerCall`: min 1, max 10000
  - `toolMode`: invalid values silently fall back to `"auto"`

- **`flat` mode logs a warning when request count exceeds 500**: setting
  `"toolMode": "flat"` on a large workspace now prints a console warning advising
  the user to switch to `"auto"` or `"drilldown"`. The mode is still honoured.

### Added

- **`list_requests` and `search_requests` now return `id`** on each request entry.
  Clients and AI agents can use this stable ID with `run_request` to target a
  specific request unambiguously, even when names are duplicated across folders.

- **`run_request` accepts `requestId`** (from `list_requests`/`search_requests`).
  When provided it takes precedence over the `request` name argument, eliminating
  ambiguity with duplicate request names. The name argument remains supported as
  a fallback.

- **Fuzzy/partial matching for collection and folder resolution**: MCP tools that
  accept a `collection` or `folder` argument now fall back through
  exact → case-insensitive → substring → (folder) segment matching before failing.
  Error messages include the full candidate list so AI agents can self-correct in
  one round-trip without calling `list_collections`/`list_folders` first.

### Documentation

- Updated all MCP configuration references in
  [docs/user-guide/mcp-server.md](docs/user-guide/mcp-server.md),
  [docs/user-guide/configuration.md](docs/user-guide/configuration.md), and
  [docs/configuration.md](docs/configuration.md) to reflect new defaults,
  add the `toolPageSize` field, and reframe `"flat"` mode as a footgun for
  large workspaces.

## 0.15.1 - 2026-06-24

### Fixed

- **MCP output channel no longer goes silent after `tools/list`**: a regression where
  calling `tools/list` (or any MCP operation) silently removed the "HTTP Forge" output
  channel has been resolved. Root cause was `bootstrapNodeRuntime` clearing the global
  `ServiceContainer` singleton that the extension host uses for its `ConsoleService` and
  all other VS Code services. MCP sub-runtimes now run in an isolated container that never
  touches the global singleton.

- **MCP `tools/list` no longer triggers redundant collection reads under concurrent load**:
  simultaneous `tools/list` requests with a cold tool cache no longer each spawn independent
  file-system walks. A pending-request registry collapses them into a single build and
  shares the result.

- **MCP flat-mode `tools/call` stopped leaking a file-system watcher per call**: internal
  container resources used for collection-ID resolution are now reliably released after each
  dispatch.

- **Collection mutation operations (`Add Request`, `Create Folder`, `Duplicate Folder`, etc.)
  no longer trigger a full disk reload on every save**: the collection service now correctly
  distinguishes self-writes from external file changes. Self-writes update the in-memory
  state directly and skip the disk reload, keeping the tree view responsive. External
  changes (e.g. pulling a collection repo) still reload from disk as expected.

- **`Create Folder` and `Add Request` now appear instantly in the tree** without waiting for
  a file-watcher debounce cycle. Previously the new item was missing from memory until the
  next reload because both operations read from a stale store cache.

- **`Duplicate Folder` now reflects the full copied tree immediately** instead of showing
  a partial or empty duplicate until the next background reload.

## 0.15.0 - 2026-06-24

### Added

- **MCP drill-down tool mode for large workspaces** (`mcp.toolMode`:
  `flat` | `drilldown` | `auto`, default `flat`). `flat` keeps one tool per
  request (best for normal workspaces). `drilldown` exposes a small fixed set of
  generic tools — `list_collections`, `list_requests`, `run_request`,
  `run_folder`, `run_collection`, `run_suite` — whose arguments select the target
  (collection/suite names provided as `enum`s so AI agents pick real values).
  `auto` switches to drill-down once the request-tool count exceeds
  `mcp.drilldownThreshold` (default `200`), keeping the tool list bounded.

### Documentation

- Documented the MCP drill-down tool mode: a new “Tool modes — flat vs
  drill-down” section in [docs/user-guide/mcp-server.md](docs/user-guide/mcp-server.md)
  (mode comparison, the six generic tools, the agent drill-down flow), plus
  `toolMode`/`drilldownThreshold` reference rows and JSON examples in
  [docs/configuration.md](docs/configuration.md) and
  [docs/user-guide/configuration.md](docs/user-guide/configuration.md).

## 0.13.7 - 2026-06-23

### Changed

- **Response body is now a raw string (Postman parity)**: `pm.response.body` is no
  longer eagerly parsed — it holds the raw response text, matching Postman. Use
  `pm.response.json()` to parse or `pm.response.text()` for the string. The legacy
  `responseBody` global is likewise always a string. Existing scripts that read
  parsed objects keep working via `json()`/`text()` and the response assertions.
  See [docs/user-guide/postman-compatibility.md](docs/user-guide/postman-compatibility.md).

### Added

- **Legacy Postman sandbox globals** so older scripts and Newman-exported
  collections run unmodified: `request`, `environment`, `globals`, `data`,
  `iteration` (both phases) and `responseBody`, `responseCode`, `responseHeaders`,
  `responseTime`, `responseCookies`, `tests[...]`, plus
  `postman.getResponseHeader()` / `postman.getResponseCookie()` (test phase), and
  the `tv4` JSON Schema validator global.

### Fixed

- **MCP tool names no longer exceed the 128-character limit** enforced by
  providers such as Anthropic. Names now use short deterministic hash tokens
  instead of the long embedded IDs; calls resolve back to the right
  request/collection/folder/suite by scanning current items (with a legacy
  fallback for already-listed names). Tool **descriptions** were also hardened to
  consistently name the request/folder/collection for better fuzzy matching.

- **MCP `tools/list` no longer returns duplicate tools**: same-named sibling
  folders previously produced identical tool names. The list is now de-duplicated
  by name. The CORS `Access-Control-Allow-Headers` also advertises `Mcp-Session-Id`.

## 0.13.6 - 2026-06-23

### Added

- **Postman-compatible async script execution**: scripts no longer end the moment
  their synchronous code returns. Pending timers (`setTimeout`/`setInterval`) and
  un-awaited Promises are drained before the request advances, so deferred
  `pm.globals` / `pm.environment` / `pm.variables` writes are committed for the
  next request — **without** needing `await`. Errors thrown inside timer/Promise
  callbacks are reported as non-fatal console errors, and runaway timers are
  bounded by the script timeout. See
  [docs/postman-compatibility.md](docs/postman-compatibility.md).
- **`scripts.timeout` config** (default `5000` ms): a per-script budget that
  bounds both synchronous CPU time and the asynchronous drain window. See
  [docs/configuration.md](docs/configuration.md).

## 0.13.5 - 2026-06-22

### Fixed

- **`pm.globals` now persists across requests**: a global set with
  `pm.globals.set()` in one request (or in a pre-request script) is now visible to
  later requests in the same run, matching Postman's workspace-wide scope.
  Globals share the same live persistence mechanism as environment variables, so
  `unset()` and `clear()` propagate too. Globals defined in `_global.json` act as
  defaults and are not removed by `unset()` / `clear()` (only session-set globals
  are).

## 0.13.4 - 2026-06-22

### Added

- **Configurable script scope** (`scripts.scope` in `http-forge.config.json`):
  choose `"shared"` (default — all script levels and both phases share one scope)
  or `"isolated"` (Postman-compatible — each level runs in its own scope, sharing
  state only through `pm.variables` / `pm.environment` / `pm.globals`). Use
  `"isolated"` for Postman collections that re-declare the same identifiers at
  multiple levels. See [docs/configuration.md](docs/configuration.md) and
  [docs/postman-compatibility.md](docs/postman-compatibility.md).

## 0.13.3 - 2026-06-22

### Added

- **Import progress feedback**: importing an OpenAPI spec now shows a progress
  notification ("Importing OpenAPI spec…"), matching the Postman collection
  import. The Collections tree refreshes once the import completes.

### Changed

- **Faster, quieter collection imports**: the collections filesystem watcher is
  now debounced, so a single import no longer triggers repeated tree reloads
  while files are still being written. This removes the burst of
  `Unexpected end of JSON input` warnings and noticeably speeds up importing
  large Postman/OpenAPI collections.


## 0.13.2 - 2026-06-22

- **Run Folder**: you can now run an individual folder inside a collection. Right-click any folder in the **Collections** tree and choose **Run Folder** — it opens the same Test Suite runner used by **Run Collection**, scoped to just that folder's requests (including nested subfolders). The results, Statistics, grouping, and HTML report are identical to a collection run, and you can **Save** the run as a reusable suite (named `Collection / Folder`).
  - **CLI**: a new `run-folder` command runs a folder headlessly: `http-forge run-folder --collection <id> --folder "Auth/Login"`. Use `--no-recursive` to run only the requests directly in that folder (excluding subfolders). All other `run-collection` options (`--environment`, `--var`, `--iterations`, `--stop-on-error`, `--delay`, `--include`, `--output`) are supported.
  - **MCP**: the MCP server now exposes a per-folder tool (`folder__<collectionId>__<path>`) for every folder in every collection, alongside the existing request/collection/suite tools. The tool accepts an optional `recursive` argument (default `true`).

## 0.13.1 - 2026-06-19

### Added

- **Grouped test-suite results**: the Test Suite results list now groups requests by **iteration**, then by **collection + folder** (matching the HTML report). Group headers carry the collection/folder path so each result row only needs the request name. Redundant `NN - ` numeric prefixes are stripped from folder segments.
- **Statistics — request labels + call counts**: the Statistics tab's Response Time table now shows the full `Collection › Folder › Request` label for each row and a new **Calls** column with the number of executions per request.
- **CLI runs appear in the History tab**: because the core runtime now always persists results, suite/collection runs executed from the CLI (even without `--include report`) show up in the VS Code **History** tab and can be loaded into the Results and Statistics tabs.
- **Postman Compatibility Matrix** guide ([docs/user-guide/postman-compatibility-matrix.md](docs/user-guide/postman-compatibility-matrix.md)) documenting supported `pm.*` script APIs and their status, including the newly added `.contain()`, `pm.response.to.have.jsonSchema()`, and `pm.test.skip()` / `fail()` / `index()`.

### Changed

- **GraphQL schema introspection uses the resolved URL**: fetching a GraphQL schema in the Request Tester now uses the resolved URL preview (with `{{variables}}` substituted) when available, falling back to the raw URL.
- **Jump-to-request expands ancestors**: clicking a request link in the HTML report timeline now opens all parent collapsible sections so the target detail is visible.

### Internal

- **Test Suite webview split into ES modules**: the monolithic `resources/features/test-suite/modules/main.js` was split into focused modules (`state`, `utils`, `statistics`, `results-view`, `suite-editor`, `run`, `history`, and a small `main` entry point) bundled by esbuild. No behavior change.

## 0.13.0 - 2026-06-18

### Added

- **Phase 3 — Cloud secret providers (`{{secret:alias/path}}`)**: Secrets stored in external vaults can now be referenced directly in request URLs, headers, body, and auth fields using the `{{secret:alias/path}}` template syntax. Supported providers:
  - **AWS Secrets Manager** — AWS SDK default credential chain (env vars, IAM roles, ECS task roles); supports `#jsonField`
  - **Azure Key Vault** — `DefaultAzureCredential` (env vars, managed identity, CLI login); supports `/version`
  - **Google Secret Manager** — Application Default Credentials; supports `/versions/<n>`
  - **HashiCorp Vault (KV v2)** — `VAULT_TOKEN` + `VAULT_ADDR`, optional `mountPath` and `X-Vault-Namespace`; no SDK required (built-in `fetch`)
  - **1Password** — `op` CLI session or `OP_SERVICE_ACCOUNT_TOKEN` service account (optional `@1password/sdk`)
  - **Doppler** — `DOPPLER_TOKEN` service token; no SDK required (built-in `https`)
  - Credentials are **never stored** in HTTP Forge — each provider delegates to its SDK/CLI/env default chain
  - All six providers work **zero-config** when the matching credentials/env vars are present; configure or add aliases in `http-forge.config.json` under `secrets.providers`
  - Cloud SDKs are **not bundled** with the extension — they're loaded on demand from the project's `scripts.modulePaths`, keeping the extension slim
  - Tokens are resolved in parallel before variable interpolation; results are request-scoped (no cross-request leakage)
  - See the [Secret Providers guide](docs/user-guide/secret-providers.md)

- **Phase 2 — OS Keychain secrets (VS Code SecretStorage)**: Environment variables can now be promoted to the OS keychain (Windows Credential Manager, macOS Keychain, Linux Secret Service) directly from the Environment Settings UI. Click the 🔒 lock icon on any environment variable row to promote it. Keychain secrets:
  - Never appear in any JSON file or git history
  - Survive VS Code restarts
  - Are resolved transparently via `{{varName}}` syntax — no change to request files
  - Can be demoted back to plaintext at any time

- **Phase 1 — CLI `--var` flag + `process.env` bridge**: The `@http-forge/cli` now accepts `--var KEY=VALUE` (repeatable) for injecting variables at runtime, and automatically bridges all `process.env` variables at lowest priority. This enables secret injection in CI/CD pipelines without storing values in config files:
  ```bash
  API_KEY=$SECRET http-forge run-suite smoke --env prod
  http-forge run-suite smoke --env prod --var apiKey=$SECRET
  ```

## 0.12.2 - 2026-06-17

### Changed

- **Documentation — MCP/CLI alignment**: Updated user and architecture docs to match current behavior across extension, core runtime, and CLI:
  - MCP report links documented as HTTP-served `report.uri` (`/report?path=...`) rather than direct `file://` paths
  - CLI MCP lifecycle usage documented as `mcp-server start|stop|status`
  - README now explicitly highlights headless/CI CLI usage and points to the standalone/CLI guide
- **CLI guide enhancements**: Added npm install instructions for `@http-forge/cli`, CLI repository link, and expanded MCP JSON-RPC usage examples (`initialize`, `tools/list`, `tools/call`, `/health`, and legacy `/tools/execute`).

## 0.12.1 - 2026-06-17

### Added

- **MCP Server — `iterations` parameter for collections**: The `collection__<colId>` tool now supports the `iterations` parameter, allowing collections to run multiple times (matching test suite behavior). When `iterations > 1`, the summary output includes the iterations count. This enables use cases like stability testing without requiring a test suite.


## 0.12.0 - 2026-06-16

### Added

- **MCP Server — collection runs now generate HTML reports**: Running a collection via the MCP server (`collection__<colId>` tool) now produces the same rich HTML report as a test suite run. Results are saved to `.http-forge-cache/results/temp-<colId>/run-*/` and the report URI is included in the tool response.

- **MCP Server — `include` parameter for collection tools**: `collection__<colId>` tools now accept the same `include` array as suite tools: `perRequest` (per-request result details), `failedOnly` (failed request details regardless of outcome). Consistent API surface across all multi-request tools.

- **MCP Server — clickable HTML report URI**: The `report` field in tool responses contains `uri` (served as `http://<host>:<port>/report?path=...`). AI clients render this as a clickable link that opens the report directly in the browser.

- **Test Suite UI — Export HTML opens rich report**: The "Export HTML" button now opens the same pre-generated HTML report produced at run time (via `HtmlReportGenerator`) rather than building a separate minimal template from in-memory data. The report is opened in the system browser via `vscode.env.openExternal`.

### Fixed

- **MCP Server — headers and query parameters not sent correctly**: When running requests via MCP, collection requests store headers and query parameters as `{key, value, enabled}[]` arrays. The executor was casting them directly as `Record<string, string>`, causing headers to be sent as `"0": "[object Object]"` instead of their real key/value pairs. All three tool types (`request__`, `collection__`, `suite__`) are now fixed — arrays are reduced to objects, disabled items are skipped, and auth/params conversion matches the UI flow exactly.

- **Test Suite — stable result directory for collection-sourced suites**: Temporary suites created from a collection ("Run as Suite" context menu) previously generated a new random ID each time, creating a new result directory per run. They now use a deterministic ID (`temp-<collectionId>`), so all runs of the same collection share a single top-level results directory.

## 0.11.28 - 2026-06-03

### Added

- **Script execution — legacy Postman API support**: Added backward-compatible `postman.*` global namespace to the VM sandbox alongside `pm.*`. Old scripts using `postman.setGlobalVariable()`, `postman.setEnvironmentVariable()`, etc. now work unchanged. Both APIs are now fully supported.

- **Script execution — legacy Postman global variables**: Response scripts can now use the legacy Postman API:
  - `responseBody` (string) — raw response body text, auto-injected before script execution
  - `tests[]` (object) — assign boolean values to create assertions, e.g. `tests["my check"] = true`. Values are automatically converted to test assertions.

- **Module loader — lodash shim expansion**: Extended lodash shim from basic functions to 25+ utility functions, providing near-complete lodash compatibility:
  - Object: `keys`, `values`, `entries`, `assign`, `merge`, `omit`, `pick`
  - Collection: `each`, `forEach`, `map`, `filter`, `find`, `reduce`, `includes`
  - Type checks: `isObject`, `isArray`, `isString`, `isNumber`, `isFunction`, `isNil`, `isEmpty`
  - These functions now work even when lodash is not installed via `modules/package.json`

### Fixed
- **Module loader — error handling**: Built-in modules (uuid, crypto, path, lodash, moment, etc.) are now always available without requiring a `modules/` directory. The error "no valid modules/ directory found" now only appears when attempting to load relative paths or workspace modules. This allows scripts to use `require('crypto')`, `require('uuid')`, etc. without additional setup.

- **OpenAPI export — host-variable URL stripping**: Request URLs that begin with an arbitrary `{{varName}}` host variable (e.g. `{{dcqHost}}/DCQ/templates/GetEpg`) are now handled correctly. Previously, only `{{baseUrl}}`-style names were stripped; any other variable became a spurious path segment (`/{dcqHost}/...`). The exporter now strips any leading `{{varName}}`, resolves it via the selected environments, and adds a concrete server entry. When the variable is unresolvable, an OAS server-variable entry is emitted: `url: '{varName}', variables: { varName: { default: '' } }`.

- **OpenAPI export — environment variable placeholders in examples**: `{{varName}}` tokens in parameter examples (path, query, header) and request body examples are now replaced with `<varName>` so the exported spec contains readable placeholders rather than raw template syntax or exposed configuration values.

## 0.11.27 - 2026-05-28

### Added

- **Duplicate Collection**: Right-click a collection in the Collections tree → **Duplicate Collection**. Creates a full copy including all folders, requests, scripts, schemas, and body files.
- **Duplicate Folder**: Right-click a folder → **Duplicate Folder**. Copies the folder and all nested requests within the same collection.
- **Duplicate Request**: Right-click a request → **Duplicate Request**. Copies the request into the same folder.

### Changed

- **Dead code removal**: Removed unused files (unwired V2 / orchestrator / command layer). No public API changes — only internal code that was never imported or referenced.
- **Dirty indicator on tab title**: The tab title now shows a `●` prefix (e.g., `● GET /users`) when there are unsaved changes, matching VS Code's native editor convention.

## 0.11.26 - 2026-05-26

### Added

- **Save-on-close confirmation**: When closing a request panel with unsaved changes, a modal dialog prompts "Save" or "Don't Save" — preventing accidental data loss. Works for both collection requests and suite request editors.
- **Confirm-before-overwrite dialog**: When opening a new request in a panel with unsaved changes, a unified modal offers four options: "Save & Continue" (saves then opens new), "Discard" (overwrites without saving), "Open in New Panel" (keeps dirty panel, opens new one), or Cancel. Replaces the previous "Overwrite / Open in New Panel" dialog.
- **Open Original** menu action: Suite request context menu (`⋯`) now includes "↗ Open Original" — opens the source collection request in a standard Request Tester panel (no suite context), allowing direct editing of the collection version.

### Changed

- **Save button highlight**: The Save button now shows a pulsing visual indicator (`.has-changes` class) when the panel has unsaved modifications, providing clear at-a-glance feedback.
- **`dirtyStateChanged` includes request state**: The webview dirty notification now sends the full request data snapshot, enabling the extension to save on close without requiring the webview to still be alive.

## 0.11.25 - 2026-05-22

### Added

- **Suite description**: Editable description field in the suite header (between name and Run/Stop buttons). Click to edit via dropdown textarea overlay (no layout shift). Hover shows full multi-line tooltip preserving newlines. Persisted in suite JSON.
- **Per-request description**: Each request in a suite now has a description line below its name. Same interaction: click to edit (overlay textarea), hover for multi-line tooltip. Documents what each request does in the test flow.

### Changed

- **Modified badge → dot indicator**: The "modified" text badge on customized requests is now a compact 6px colored dot, saving horizontal space while remaining visible at-a-glance.
- **Menu trigger hover-reveal**: The `⋯` action menu button is now hidden by default and appears on row hover, reducing visual noise.

## 0.11.24 - 2026-05-21

### Fixed

- **Suite runner executes only first instance of duplicate requests**: When the same request was added to a suite multiple times (each with different customizations), only the first instance's data was used for all executions. The runner now resolves each entry by its unique `slug` via `getRequestBySlug()` instead of `getRequestWithContext(collectionId, requestId)` which always matched the first occurrence.
- **Adding requests to suite produces generic slugs (`request`, `request-2`, ...)**: The webview only sent `collectionId`, `requestId`, and `enabled` when adding requests. Without `name`, slug generation fell back to `'request'`. Now sends `name`, `method`, `collectionName`, and `folderPath` so `generateSlug()` always produces meaningful slugs like `get-content-videourl-t7`.

### Changed

- **Dead code cleanup**: Removed unused `selectedRequestKeys` array from suite run handler.

## 0.11.23 - 2026-05-20

### Added

- **Property/index access in templates**: Use `{{arr[0]}}`, `{{obj.key}}`, or chained access `{{arr[0].name}}` directly in URLs, headers, and body fields. Works with typed variables stored via `pm.*.set()` — consistent behavior with filter pipes like `{{arr | first}}`.

### Fixed

- **Filter pipes in scripts cause syntax errors**: Using `{{variable | filter}}` inside `pm.test()` or other script strings (e.g. `pm.test("Found {{ids | first}}", ...)`) caused "missing ) after argument list" errors. The script executor's `replaceIn` now correctly deserializes typed variables before passing them to filters.

## 0.11.22 - 2026-05-20

### Added

- **Typed variable support in template filters**: Array, object, number, and boolean variables set via `pm.environment.set()` (or any scope) now work directly with filter pipes. For example, `{{users | first}}` correctly extracts the first element from an array variable, and `{{config | prop("retries")}}` reads a nested property from an object variable — no manual `parseJSON` filter needed.

### Changed

- **Type-safe variable serialization**: Non-string values stored via `pm.*.set()` use an internal type marker to distinguish typed values from plain strings. This eliminates the ambiguity where a string `"true"` could be confused with a boolean `true`. The `get()` API always returns the exact type that was stored.

## 0.11.21 - 2026-05-20

### Fixed

- **Save Suite loses request customizations**: The "Save Suite" action now includes the `slug` field when serializing requests. Previously, saving a suite from the webview dropped the slug mapping, causing all folder-based request customizations (body, headers, scripts, auth) to become unlinked.
- **Duplicate Suite loses request customizations**: The "Duplicate Test Suite" command now copies the source suite's request folders to the new suite directory. Previously, only the suite metadata was duplicated while the actual request data (stored in `<suiteDir>/<slug>/`) was not copied.
- **Save button enabled without changes in suite edit mode**: When editing a suite request, the save button now starts disabled (clean state) and only enables after actual modifications. Previously it was auto-enabled on panel load.
- **Delete history run confirmation**: Moved `window.confirm()` (which doesn't work in VS Code webviews) to a proper `vscode.window.showWarningMessage` modal dialog on the extension host.
- **"Back to latest" reloads correctly**: Clicking "Back to latest" now loads the most recent run via the standard history-load path instead of clearing state to an empty view.
- **Config inputs not updated on history load**: Loading a historical run now updates the iterations, delay, and stop-on-error inputs to reflect that run's configuration.

### Changed

- **Dead code cleanup**: Removed unused `log()` function and deprecated state properties from test suite `main.js`.

## 0.11.20 - 2026-05-19

### Fixed

- **Test Suite result filename mismatch**: `buildResultFileName()` in the webview now applies `sanitizeName()` to the requestId before interpolating, matching the backend `ResultStorageService` behavior. Previously, result files with uppercase or special characters in requestId could not be loaded from the Results tab.

### Removed

- **Dead code cleanup**: Removed `getStatusIcon()` and `renderResultItem()` from test suite `main.js` — both were unreachable.

## 0.11.19 - 2026-05-01

### Added

- **Suite Request Customization**: Edit individual requests within a test suite without modifying the source collection. Changes are stored in a per-request folder under the suite directory (`<suiteDir>/<slug>/request.json`).
  - **Edit button**: Open a suite request in the Request Tester panel for editing (URL, params, headers, body, auth, scripts)
  - **Reset to Collection**: Revert a customized suite request back to the latest version from the source collection
  - **Modified badge**: Visual indicator on requests that have been customized
  - **Suite-aware save**: "Save to Suite" button in Request Tester persists changes to the suite folder, not the collection
  - **Isolated panels**: Suite editors open in separate panels from collection editors — they never overwrite each other
  - **Schema/Doc restrictions**: Body Schema, Response Schema tabs and per-field OpenAPI schema toggles are hidden in suite edit mode; Document tab is also hidden
- **Suite Run History**: Browse, load, and delete past suite run results
  - **History tab**: Lists all past runs with pass rate, duration, and status
  - **Load historical run**: Populates both the Results tab (with virtual-scrolled request summaries) and the Statistics tab (per-request response times: min, avg, p95, p99, max)
  - **Delete run**: Remove old run data from disk
  - **History banner**: Shows which historical run is being viewed with a "Back to Latest" button

### Changed

- **Request list actions dropdown**: The per-request action buttons (Edit, Reset, Delete) are now consolidated into a single `⋯` dropdown menu, reducing row width and preventing layout wrapping. The `request-status` icon has been removed from the request list.
- **Panel isolation for suite vs collection**: When a suite editor is focused, opening a collection request creates a new panel instead of overwriting the suite editor (and vice versa).

### Fixed

- **History Load button not working**: The `loadHistoryRun` and `deleteHistoryRun` functions were inaccessible from inline `onclick` handlers because the esbuild bundle wraps code in an IIFE. Replaced with `addEventListener` pattern.
- **Statistics tab not populated on history load**: Loading a historical run now converts `manifest.requestStats` into the format expected by `renderStatistics()` and renders the Statistics tab.
- **Suite request data not loaded**: When editing a suite request, the panel now skips the collection-merge logic so the resolved request (from suite folder first, collection fallback) is used directly.

## 0.11.18 - 2026-04-30

### Changed

- **Session scope removed**: The separate "session" variable scope has been removed. `pm.environment.set()` now persists to workspace state (matching Postman's behavior). Variable resolution uses a 5-scope cascade: `variables > iterationData > environmentVariables > collectionVariables > globals`. The `pm.session` alias now delegates to `pm.environment`.

### Fixed

- **Request preparer extraVariables**: All request resolutions (params, query, headers, bearer auth, basic auth, API key) now use `extraVariables` when available. Previously only body and URL used extra variables, causing stale `{{variable}}` resolution in auth fields during collection runs.

## 0.11.17 - 2026-04-29

### Added

- **Sensitive data redaction**: History files, shared history, suite test results, and full response files now automatically redact sensitive data before writing to disk. Detected patterns include:
  - **Headers**: `Authorization`, `Proxy-Authorization`, and any header containing `token`, `cookie`, `secret`, `credential`, `api-key`, `bearer`, or `session-id` (e.g. `avs-token`, `telus-access-token-cookie`, `up-cookie`)
  - **URL query params**: Parameters with names containing `password`, `token`, `secret`, `api_key`, `client_secret`, etc.
  - **Request body fields**: JSON keys and URL-encoded form fields matching sensitive name patterns are redacted recursively
  - **Response headers/cookies**: `Set-Cookie` and other sensitive response headers are redacted in stored full responses
  - Unresolved templates (`{{variable}}`) in `originalConfig` are preserved untouched — only resolved values are redacted
  - Redacted values are replaced with `***`

### Fixed

- **Collection runner variable propagation**: Fixed a bug where `pm.environment.set()` in a post-response script did not propagate correctly to `{{variable}}` resolution in subsequent requests. The script session's `modifiedEnvironmentVariables` was returning a stale snapshot instead of the live scope mutated by `pm.environment.set()`. Now uses live scope references for accurate variable extraction.
- **Cookie jar flush in collection runner**: The cookie jar's `flush()` method is now called in the `finally` block of the suite runner, ensuring script-set cookies are persisted to the shared session store after a collection run completes.

## 0.11.15 - 2026-04-28

### Added

- **Full OpenAPI 3.0 constraint alignment**: The metadata panel for parameters, headers, and query params now supports all OpenAPI 3.0 Schema Object constraint fields organized into type-dependent groups:
  - **String**: `pattern`, `minLength`, `maxLength`
  - **Numeric**: `minimum`, `maximum`, `exclusiveMinimum` (boolean checkbox), `exclusiveMaximum` (boolean checkbox), `multipleOf`
  - **Array**: `minItems`, `maxItems`, `uniqueItems`
  - **Common**: `nullable`
- **Type-dependent constraint visibility**: Constraint groups show/hide based on the selected type. Selecting `string` hides Numeric and Array groups; selecting `integer`/`number` hides String and Array groups; selecting `array` hides String and Numeric groups. No type selected shows all groups.
- **Auto-clear hidden constraint fields**: When the type changes and a constraint group is hidden, its fields are automatically cleared (inputs reset to empty, checkboxes unchecked) to prevent stale values from persisting in the metadata.
- **Type validation in oneOf variants**: `matchesVariant()` now validates the value against the variant's declared `type` — `integer` requires `/^-?\d+$/`, `number` requires a parseable number, `boolean` requires `true`/`false`. Previously, type-only variants acted as catch-all matches.

### Fixed

- **oneOf/enum leak in OpenAPI export**: When merging parameters with different constraint kinds (e.g., `enum` + `pattern`), top-level constraints like `enum` could survive alongside `oneOf` in the exported schema, producing invalid OpenAPI. `stripConstraints()` now runs after all three branches of the different-kinds merge.
- **Data loss when incoming parameter has oneOf**: When an existing parameter with simple constraints (e.g., `enum`) collided with an incoming parameter that already had `oneOf` (from a prior import), the incoming's `oneOf` variants were lost because `buildVariantSchema()` doesn't copy nested `oneOf`. Added a dedicated `else if (is.oneOf)` branch that wraps existing as a single variant and flattens the incoming's variants.
- **Duplicate blur validation listeners**: `attachBlurValidation()` could stack duplicate `blur` event listeners on the same input element when metadata was updated repeatedly (via `syncValueElementFromMeta`). Fixed by storing the handler reference as `inp._blurValidator` and removing the previous listener before attaching a new one.
- **`exclusiveMinimum`/`exclusiveMaximum` as booleans**: Corrected these fields from numbers (OpenAPI 3.1 style) to booleans (OpenAPI 3.0 style) across types, UI (checkboxes), exporter, importer, and validator. In OpenAPI 3.0.3, `exclusiveMinimum: true` means strict `>` on the `minimum` value.

## 0.11.14 - 2026-04-27

### Added

- **Combobox for oneOf+enum parameters**: When a parameter has both `enum` and `oneOf` (e.g. from collision-merged variants where some variants are pattern-based), the Request Tester renders an editable combobox (`<input>` + `<datalist>`) instead of a strict `<select>`. This allows users to pick from known enum values or type pattern-matched values not in the enum.
- **Full panel reset on request switch**: Opening a new request in an existing Request Tester panel now performs a comprehensive reset of all tabs and sections before populating the new data. Dirty tracking is suppressed during loading so intermediate form changes don't emit false `dirtyStateChanged` events.

### Fixed

- **API Key auth section not hidden on reset**: When switching to a request without API Key auth, the API Key section and its form fields were not being cleared/hidden. Now all auth sections (Bearer, Basic, API Key, OAuth2) are uniformly reset.
- **Stale state after request switch**: Fixed multiple state leak issues when switching requests in an existing panel:
  - OAuth2 cached token and token UI now cleared (new `oauth2Manager.reset()`)
  - GraphQL cached schema, completions, explorer, and status now cleared (new `graphqlSchemaManager.reset()`)
  - Body and Response schema editors now cleared before loading (new `clearSchemas()` in schema-editor-manager)
  - Cookie preview in Settings tab now cleared or updated
  - History sidebar now always re-rendered (empty list if no history provided)
  - `lastResponse`, `lastSentRequest`, `activeHistoryEntryId` cleared to `null`
  - Collection/environment state uses unconditional assignment with fallbacks instead of guarded `if` checks

## 0.11.13 - 2026-04-27

### Added

- **OpenAPI collision-aware export**: When multiple requests normalize to the same path and HTTP method, the exporter now merges them into a single operation — appending descriptions, unioning tags, merging parameters (same constraint kind merged in place, different kinds wrapped in `oneOf`), and adding new response codes and content types.
- **Full parameter constraint round-trip**: OpenAPI import and export now preserve all schema constraint fields: `pattern`, `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `minLength`, `maxLength`, and `oneOf`. These are stored on `KeyValueEntry` and `PathParamEntry` and round-trip without data loss.
- **Constraints display in Request Tester**: The inline metadata panel for parameters, headers, and query params now shows a read-only "Constraints" section for `pattern`, min/max values, and length constraints. Parameters with `oneOf` (from merged collision variants) show a "Schema Variants" section.

### Fixed

- **`format` vs `pattern` validation**: Fixed incorrect use of `format` (a semantic hint like `"uuid"`, `"date-time"`) as a regex pattern for blur validation. `pattern` (the actual regex) is now used for validation; `format` is displayed as a tooltip hint only. This aligns with the OpenAPI 3.0 specification where `pattern` is enforced and `format` is advisory.

## 0.11.11 - 2026-04-24

### Added

- **Request Tester URL preview**: The Request Tester now resolves the preview URL using backend environment resolution, dynamic variables, filter/pipe expressions, and auth query params so the preview matches actual request execution.


## 0.11.9 - 2026-04-16

### Added

- **Document Tab**: New "Document" tab in the Request Tester panel displays request-level Markdown documentation from `doc.md` files stored alongside `request.json` in folder collections. Includes rendered Markdown view and an "Open File" button to edit the source.
- **File Watching — Collections**: Collection file changes (create, edit, delete) now auto-refresh the Collections tree view and all open Request Tester panels. No manual refresh needed.
- **File Watching — Environments**: Environment JSON file changes now auto-refresh the Environments tree view and all open Request Tester panels.
- **Request Documentation (`doc.md`)**: Each request folder can now include a `doc.md` file for inline API documentation, persisted as a `doc` field on `UnifiedRequest` / `CollectionRequest`.
- **Panel Auto-reload**: Open Request Tester panels automatically reload data from disk when underlying collection or environment files change externally (e.g. via a text editor, git operations, or another VS Code tab).

## 0.11.6 - 2026-04-06

### Fixed / Improved

- **Request Tester**: Path parameters, query parameters, and headers with `enum` arrays in their metadata now render as select dropdowns instead of text inputs. The `pattern` field provides regex validation on blur; the `format` field is shown as a tooltip hint. For path params, metadata takes priority over URL-constraint-derived values.
- **Request Tester`: show shared cookie in the header of sent request.

## 0.11.4 - 2026-03-19

### Added

- **Complete SOLID Refactoring of Webview Panels**: Comprehensive architectural refactoring of all webview panels (Environment Editor, Folder Editor, Request Tester, Test Suite) following SOLID principles. Introduced unified handler-based architecture with message router, context providers, and data providers across 40+ message handlers and 10,000+ lines of modular TypeScript code.
  - **Shared Interfaces** (`src/presentation/webview/shared-interfaces.ts`):
    - `IWebviewMessenger`: Abstracts panel communication, allows handlers to send messages without direct panel dependency.
    - `IMessageHandler`: Base interface for all message handlers with `getSupportedCommands()` and `handle()` methods.
    - `WebviewMessageRouter`: Centralized O(1) command dispatch using internal command map. New handlers can be registered without modifying existing code (Open/Closed Principle).
  - **Request Tester Panel Refactoring** (~350 lines):
    - Simplified panel class handles only lifecycle, webview HTML, and message routing.
    - `RequestTesterPanelManager` manages multiple request panels with constraints: no duplicates (one per unique request), max 5 panels open, LRU eviction policy.
    - `PanelDataProvider` implements `IPanelContextProvider` — provides current context, history storage paths, merged request data (saved + generated).
    - **9 Message Handlers** delegating specific concerns:
      1. `RequestExecutionHandler` (433 lines) — HTTP execution with collection/folder script context, cookie jar, environment variables, abortable via AbortController.
      2. `SaveRequestHandler` (191 lines) — Save request to collection or create new, resolves collectionId from collectionName.
      3. `EnvironmentSelectionHandler` (159 lines) — Environment selection, history grouped by ticket/branch, external environment change handling.
      4. `HistoryHandler` (242 lines) — Request history: use/delete/share entries, rename/move shared groups.
      5. `CookieHandler` (63 lines) — Cookie CRUD via `IAsyncCookieService`.
      6. `VariableHandler` (150 lines) — Global/environment/collection variable management.
      7. `SchemaHandler` (555 lines) — Body/response schema operations: get, save, infer, validate, capture, generate examples with JSON Schema support.
      8. `OAuth2Handler` (112 lines) — OAuth 2.0 token lifecycle via `IOAuth2TokenManager`.
      9. `GraphQLHandler` (119 lines) — GraphQL introspection & completions via `IGraphQLSchemaService`.
  - **Environment Editor Panel Refactoring**:
    - `ReadyHandler` — Send initial configuration data.
    - `ConfigHandler` — Save shared/local configuration.
    - `EnvironmentCrudHandler` — Add/delete/duplicate environments.
    - `FileHandler` — Open environment config files in editor.
  - **Folder Editor Panel Refactoring**:
    - `ReadyHandler` — Send initial folder data with item counts.
    - `SaveHandler` — Save folder properties (name, description, auth, scripts).
  - **Test Suite Panel Refactoring**:
    - `ReadyHandler` — Send suite and environment data.
    - `SaveHandler` — Suite configuration and request management.
    - `SuiteRunHandler` — Execute suite with statistics and parameterized runs.
    - `BrowseDataHandler` — File browser for data files (JSON/CSV).
    - `ExportHandler` — Export results to JSON/HTML with formatted report generation.
  - **Architecture Benefits**:
    - Single Responsibility: Each handler has one specific concern.
    - Open/Closed: New handlers can be added without modifying existing code.
    - Testability: Handlers can be unit tested in isolation.
    - Reusability: Handlers can be composed across panels.
    - Maintainability: Simpler panel class, cleaner separation of concerns.
    - Extensibility: Third-party extensions can register custom handlers.
  - **Panel-Specific Interfaces**: Each panel defines focused interfaces (Request Tester: `IPanelContextProvider`, `HistoryStoragePath`; Environment Editor: `IEnvironmentConfigProvider`; Test Suite: `SuiteRunConfiguration`, etc.).
  - **Type Safety**: All handlers implement `IMessageHandler`; panels and handlers depend on abstractions, not concrete implementations (Dependency Inversion Principle).

### Fixed / Improved

- **Request Tester`: Panel now properly tracks unsaved changes (`isDirty` state) for smart panel reuse.
- **Schema Handler**: Variable placeholder resolution (`{{var}}`) now handles edge cases in JSON before parsing (bare values, mixed strings).
- **Folder Editor**: Comprehensive folder context with item counts, auth, and script support.
- **Test Suite**: Memory-efficient result storage via `ResultStorageService` for large test runs.


## 0.11.3 - 2026-03-15

### Added

- **Full Postman Scripting API Parity**: Comprehensive update bringing near-complete `pm.*` API compatibility with Postman. 18 feature gaps identified and resolved.
  - **Async `pm.test()` support**: Test callbacks returning Promises are properly awaited.
  - **Expect chain assertions**: `.to.be.a(type)` / `.to.be.an(type)`, `.to.deep.equal()`, `.to.have.lengthOf()`, `.to.exist`, `.to.have.members()`, `.to.have.keys()`, `.to.have.string()`.
  - **`pm.iterationData`**: Read-only variable scope for data-driven testing with iteration variables.
  - **Response status getters**: `pm.response.to.be.ok`, `.success`, `.error`, `.clientError`, `.serverError` work as both getters (Postman-style) and function calls.
  - **Response headers HeaderList API**: `pm.response.headers.get()`, `.has()`, `.toObject()`, `.each()`.
  - **`pm.cookies.toObject()`**: Returns flat `{name: value}` cookie map.
  - **`pm.cookies.jar()`**: Full cookie jar API with `set()`, `get()`, `clear()`, `getAll()`.
  - **`replaceIn()` on all variable scopes**: Available on `pm.variables`, `pm.environment`, `pm.collectionVariables`, `pm.globals`.
  - **Sandbox globals**: `xml2Json()`, `jsonStringify()`, `jsonParse()` available as top-level functions in scripts.
  - **Request headers API**: `pm.request.headers.toObject()`, `.each()`.
  - **`pm.execution.setNextRequest(name)`**: Runner flow control — jump to a named request or stop execution with `null`.
  - **`pm.execution.skipRequest()`**: Skip the HTTP call from pre-request scripts.
  - **`pm.setNextRequest(name)`**: Top-level alias for `pm.execution.setNextRequest()`.
  - **`pm.visualizer.set(template, data)`**: Custom HTML visualization with Handlebars-compatible template rendering.
  - **Visualize tab in Request Tester**: Rendered visualizer output displayed in a new Visualize tab alongside Body/Headers/Tests.
  - **`pm.request.url` as Postman Url object**: SDK-compatible Url with `getHost()`, `getPath()`, `getQueryString()`, `protocol`, `host`, `port`, `path`, `query`, `hash`.
  - **Full CryptoJS**: AES/DES/TripleDES encrypt/decrypt, PBKDF2, all hash algorithms, HMAC, and encoding helpers (Hex/Base64/Utf8/Latin1/Utf16) — in addition to previously available hash/HMAC support.

### Fixed / Improved

- **Suite runner `setNextRequest` flow control**: The suite runner loop now respects `pm.setNextRequest()` — jumps to the named request, stops on `null`, or continues sequentially when unset.
- **Suite runner `skipRequest` handling**: Pre-request scripts calling `pm.execution.skipRequest()` cause the runner to skip the HTTP call while still executing post-response scripts.
- **Extension local `ExecutionResult` type**: Added `nextRequest` and `visualizerData` fields to the extension's local type definition (was causing TypeScript errors in suite-run-handler.ts).
- **Core `dist/index.d.ts` stale types**: Rebuilt core with tsup to regenerate type declarations after adding new fields to `ExecutionResult`.
- **`crypto-js` bundler fix**: Changed static `require('crypto-js')` to dynamic require pattern in module-loader.ts to prevent esbuild from failing at bundle time (crypto-js is loaded at runtime only when installed by the user).


## 0.11.0 - 2026-03-02

### Added

- **GraphQL Enhancement — Schema Introspection, Auto-Complete & Explorer**: Full GraphQL development experience with zero new dependencies — all via lightweight custom tokenizer, state machine parser, and Monaco Monarch language support.
  - **Schema Introspection**: One-click "Fetch Schema" in the body-type selector toolbar executes the standard introspection query against the current endpoint URL (with all request headers and Auth tab authorization — Bearer, Basic, API Key, OAuth 2.0 — applied). Schemas are cached per endpoint for instant reuse.
  - **Context-Aware Auto-Complete**: Schema-driven completions in the GraphQL query editor — fields, arguments, enum values, directives, fragment types, and variable definitions. A lightweight brace-counting state machine resolves the cursor context without the 680KB `graphql-js` dependency.
  - **GraphQL Syntax Highlighting**: Full Monarch tokenizer for the `graphql` Monaco language — keywords, type identifiers, variables (`$`), directives (`@`), strings (including `"""` block strings), comments (`#`), numbers, and bracket matching.
  - **Tabbed GraphQL Editors**: Vertical Query and Variables tabs (matching the Scripts tab pattern) replace the previous stacked layout. Schema Explorer lives inside the Query tab panel.
  - **Schema Explorer Panel**: Collapsible type tree inside the Query tab showing Query, Mutation, Subscription root types, enums, input types, interfaces, unions, and scalars. Search/filter box, expand/collapse all, click-to-insert fields into the query editor. Deprecated fields shown with strikethrough. Toggling the explorer on automatically switches to the Query tab.
  - **Operation Selector**: Dropdown auto-populated from named operations in the query document — select which operation to execute. `operationName` is included in the request body and saved with the request.
  - **Backend Services**: `GraphQLSchemaService` (DI-registered singleton) for introspection + schema parsing + caching. `GraphQLCompletionProvider` for context analysis + completion generation. `GraphQLHandler` message handler for webview↔extension communication.
- **Template Engine — Filters, Expressions & String Concatenation**: A powerful new template engine extending the `{{  }}` variable syntax with Thunder Client-compatible filter pipes, sandboxed JavaScript expressions, and string concatenation — all usable in URL, headers, body, params, and scripts.
  - **25+ Built-in Filters**: Pipe-based filter syntax `{{variable | filter1 | filter2(args)}}` with chaining support. Includes: `upper`, `lower`, `trim`, `length`, `substring`, `replace`, `split`, `join`, `removeQuotes`, `removeSpaces`, `format`, `add`, `subtract`, `multiply`, `abs`, `btoa`, `atob`, `urlEncode`, `urlDecode`, `hash`, `hmac`, `first`, `last`, `at`, `slice`, `unique`, `filter`, `map`, `prop`, `parseJSON`, `stringify`, `isEmail`, `isUrl`, `setIfValue`, `setNull`.
  - **JavaScript Expressions in `{{ }}`**: Evaluate JS expressions inline — `{{price * quantity}}`, `{{status === 'active' ? 'yes' : 'no'}}`, `` {{`Hello ${name}`}} ``. Sandboxed via Node.js `vm` module with 100ms timeout and safe built-ins only (Math, Date, JSON, String, etc.).
  - **String Concatenation**: `{{firstName + ' ' + lastName}}`, `{{baseUrl + '/api/' + version}}` — compose values inline.
  - **No-Input Filters**: `{{@ | btoa}}` generates a value from filters alone (no input variable needed).
  - **Variable References in Filter Args**: `{{price | add(tax)}}` looks up `tax` as an environment variable. Quoted args are always literals: `{{name | replace("old", "new")}}`.
  - **Nested Property Paths**: `{{response | prop("data.user.name")}}`, `{{users | map("address.city")}}`, `{{items | filter(meta.status=active)}}` — dot-notation traversal for `prop`, `map`, and `filter` filters.
  - **Environment Variables in Dynamic Variable Args**: `{{$randomInt(minValue, maxValue)}}` resolves `minValue` and `maxValue` from environment before generating the random integer.
  - **5-Step Resolution Pipeline**: Templates resolve in order: `$dynamic` variables → filter chains → variable lookup → JS expressions → original text. Applied consistently in both Request Tester and Script Executor.
- **Script Template Pre-Resolution**: `{{variable}}` templates now auto-resolve directly in pre-request and post-response script source code before execution — no need to wrap strings in `replaceIn()`. Filters, expressions, dynamic variables, and string concatenation all work inline. Postman-compatible: explicit `replaceIn()` calls remain safe (already-resolved strings are a no-op).
- **Monaco IntelliSense for Templates & Scripts**: Context-aware code completion in all Monaco editors (request body, GraphQL, pre-request, post-response).
  - **Template completions**: Type `{{` to see all environment, collection, and global variables with live values. Type `$` inside `{{ }}` for 18 dynamic variables. Type `|` for 30+ filter suggestions grouped by category (String, Math, Encoding, Hash, Array, Object, Validation) — filters with parameters include tab-stop snippets.
  - **Script API completions**: Type `hf.`, `pm.`, or `ctx.` in script editors to get full IntelliSense for the scripting API — variable scopes (`get`, `set`, `has`, `replaceIn`), request/response objects, cookies, test/expect assertions, `sendRequest`, and `info`. Deep chain support: `hf.response.to.have.status()`, `hf.request.headers.upsert()`, `expect().to.equal()`, etc.
- **OAuth 2.0 Authentication**: Full OAuth 2.0 support with all four grant types — now at feature parity with Postman for authentication.
  - **Authorization Code + PKCE**: Browser-based authorization via VS Code URI handler callback. PKCE S256 challenge enabled by default for security.
  - **Client Credentials**: Server-to-server token acquisition with automatic caching.
  - **Password (Resource Owner)**: Username/password grant for legacy systems.
  - **Implicit**: Browser-based token retrieval for SPAs and legacy clients.
- **Token Management**: Intelligent token lifecycle with in-memory caching, automatic expiry detection (30s buffer), and refresh token support. Tokens survive VS Code restarts via SecretStorage persistence.
- **OAuth2 Webview UI**: Full-featured form in the Authorization tab with:
  - Grant type selector with context-sensitive fields (auth URL, token URL, callback URL, PKCE toggle, username/password).
  - Advanced options panel: audience (Auth0), resource (Azure AD), token prefix, token field, client authentication mode (body vs header).
  - Token status area: Get New Token, Refresh Token, Clear Token buttons with token preview, expiry display, and error feedback.
- **Advanced OAuth2 Options**: `audience`, `resource`, `extraParams`, `callbackUrl`, `clientAuthentication` (body/header), `state`, `pkceMethod` (S256/plain) fields in `OAuth2Config` type and request schema.
- **OAuth2 Backend Services**: `OAuth2TokenManager` (singleton) with `IOAuth2TokenManager` interface, registered in DI container. `OAuth2Handler` message handler for webview communication. VS Code URI handler for `/oauth2/callback`.

### Fixed / Improved

- **GraphQL frontend argument completions**: Fixed `computeCompletionsLocally()` showing field completions (instead of argument completions) when the cursor is inside parentheses — e.g. `query { users(fi|` now correctly shows arguments of the `users` field instead of Query-level fields. Root cause: no parenthesis-depth tracking in the local completion path. Added `parenDepth` counter and `getArgumentCompletionsLocal()` helper that walks back to the field before `(`, resolves parent type, and returns the field's `args`.
- **GraphQL handler unused dependencies**: Removed unused `envConfigService` and `contextProvider` constructor parameters from `GraphQLHandler` — the handler only uses `IHttpClient` for schema introspection. Updated call site in `RequestTesterPanel` to pass only `httpClient`.
- **API Key field casing bug**: Fixed `rawAuth.apiKey` (camelCase) → `rawAuth.apikey` (lowercase) mismatch in `initializePanelData()` — API key config was silently lost when loading requests through the panel init path.
- **OAuth2 client_id leak in auth code flow**: Removed redundant `client_id` body parameter in authorization code token exchange — `applyClientAuth()` now handles all client credential placement to avoid rejection by strict OAuth2 servers (Auth0, Okta).
- **Stored refresh tokens recovered on restart**: `getToken()` now reads refresh tokens from SecretStorage when the in-memory cache is empty, avoiding unnecessary re-authentication after VS Code restarts.
- **clearAllTokens() clears SecretStorage**: Previously only cleared the in-memory cache, leaving orphaned refresh tokens in SecretStorage.
- **Snapshot dirty detection for all auth types**: `takeSnapshot()`/`hasChangedFrom()` now tracks `basicAuth`, `apiKey`, and `oauth2` state in addition to `authType`/`bearerToken`.
- **Concurrent auth flow protection**: Starting a new browser-based auth flow now properly rejects any pending previous flow instead of silently overwriting it.
- **Timeout cleanup**: Auth flow timeouts now clear the pending callback reference, preventing stale callbacks from interfering with subsequent flows.
- **OAuth2 state sync on form edits**: Every input/change event in the OAuth2 form now syncs `state.oauth2` via `getConfig()`, ensuring `buildAuth()` always reads fresh data for save and send operations.
- **Non-form OAuth2 fields preserved**: `getConfig()` spreads existing `state.oauth2` as a base before overlaying DOM values, so fields without form inputs (`callbackUrl`, `resource`, `extraParams`, `state`) survive round-trips.
- **Removed legacy `fetchOAuth2TokenLegacy`**: Dead code path eliminated — `OAuth2TokenManager` handles all grant types; `tokenManager` is now a required constructor parameter in `RequestPreparer`.


## 0.10.1 - 2026-03-01

### Added

- **Generate Example from editor content**: The "Generate Example" buttons on both Body Schema and Response Schema tabs now send the **current editor content** to the backend, so the generated example always matches what is visible in the schema tab — even if the user has edited the schema after loading. The backend falls back to collection/context lookup only when no editor content is provided.
- **Response Schema `$ref` support for examples**: Response schema `components` (shared `$ref` definitions) are now preserved separately when applying response schemas, ensuring `$ref`-heavy schemas resolve correctly during example generation.
- **Active status code for response example**: The "Generate Example" button on the Response Schema tab now sends the active status-code sub-tab to the backend, so the example is generated for the status code the user is currently viewing (e.g. 400, 500) rather than always defaulting to 200.

### Fixed / Improved

- **Generate Example not working**: Fixed a critical bug where clicking "Generate Example" on the Body Schema tab produced no output. Root cause: the backend's `findRequest()` returned the saved collection item (persisted before schemas were generated), so `bodySchema` was `undefined`. Now `findRequest()` backfills missing `bodySchema`/`responseSchema` from the in-memory context request when the collection item lacks them.
- **Generate Example not applied to body editor**: The `exampleBodyGenerated` message handler showed a status message but never called `setBodyValue()` to populate the body editor. Now the generated JSON is written into the body tab.
- **Generate Example blocked for ad-hoc requests**: The `if (!collectionId || !requestId)` guard on both generate-example buttons prevented them from working on unsaved/ad-hoc requests (e.g. requests opened from Spring API Tester). Guard removed.
- **Schema merge priority — saved wins consistently**: All fields in `mergeCollectionRequests()` now use saved-first priority (`saved.X ?? base.X`), including `responseSchema`, `bodySchema`, `deprecated`, and `description`. This preserves the user's manual edits; users can delete the saved request to pick up fresh base values.
- **Schema tab load priority**: `loadSchemas()` now applies in-memory `state.requestData.bodySchema`/`responseSchema` first and only falls back to a backend round-trip when no in-memory schemas exist, preventing stale persisted schemas from overwriting fresh data.

## 0.10.0 - 2026-02-26

### Added

- **OpenAPI Round-Trip**: Full OpenAPI 3.0.3 import and export support — all 6 phases of the [OPENAPI-SOLUTION.md](docs/OPENAPI-SOLUTION.md) are now complete.
  - **Import OpenAPI Spec**: Parse `.yaml`/`.json` OpenAPI 3.0 files into fully hydrated HTTP Forge collections with requests, body/response schemas, tag-based folder structure, and environment creation from server URLs. Supports `$ref` resolution via `@apidevtools/json-schema-ref-parser`.
  - **Export as OpenAPI**: Generate valid OpenAPI 3.0.3 YAML/JSON from collections — maps requests, auth, params, body formats, response schemas; deduplicates components; resolves server URLs from environments.
  - **New commands**: `Export as OpenAPI` (collection context menu), `Import OpenAPI Spec` (view title bar), `Infer Response Schema` (request context menu).
- **Schema Editor UI**: Two new tabs in the Request Tester — **Body Schema** and **Response Schema** — with Monaco editors for viewing and editing JSON Schema definitions.
  - **Body Schema toolbar**: "Infer from Body" (reads live editor content with variable resolution), "Generate Example", "Validate Body".
  - **Response Schema toolbar**: "Infer from History" (reads saved response history with correct environment/path resolution), "Capture Last Response", "Generate Example".
  - **Status code sub-tabs**: Response Schema tab shows per-status-code (200, 400, 404, etc.) sub-tabs with color-coded indicators (2xx green, 4xx amber, 5xx red).
- **Schema Inference Engine**: Automatic response/body schema generation from multiple sources.
  - `SchemaInferrer`: JSON Schema inference from sample values with recursive object/array handling, format detection (date-time, email, URI, UUID), nullable semantics.
  - `HistoryAnalyzer`: Groups saved `FullResponse` files by status code, infers schemas from response bodies, captures examples and consistent headers.
  - `ScriptAnalyzer`: Regex-based static analysis of post-response scripts to extract field paths, type hints, and expected status codes.
  - `SchemaInferenceService`: Orchestrates merge with priority: user-edited > history > script hints.
  - `ExampleGenerator`: Generates example JSON from schema definitions (allOf, oneOf, discriminators, enums, formats).
- **Inline metadata editing**: Params, headers, and query parameter rows include expandable metadata panels for editing `type`, `description`, `required`, `format`, `enum`, and `deprecated` — enabling OpenAPI-quality annotations directly in the UI.
- **Schema storage**: `response.schema.json` and `body.schema.json` sidecar files stored alongside each `request.json`. Extended `KeyValueEntry` type with optional metadata fields.

### Fixed / Improved

- **Schema dirty detection**: Body Schema and Response Schema editor changes now properly enable the Save button. Metadata changes (params, headers, query) also tracked in save snapshot.
- **Live body data for inference**: "Infer from Body" and "Validate Body" read the current editor content (with `sentRequest` body as highest priority when variables are resolved) instead of the stale saved collection body.
- **Variable placeholder resolution**: `{{variable}}` placeholders in JSON body are resolved to dummy values before parsing for schema inference, preventing "Could not infer schema" errors.
- **History path resolution**: "Infer from History" now uses `contextProvider.getHistoryStoragePath()` to get the correct `requestPath` (including folder path) and active `environment`, fixing empty schema results when history was stored under a different path/environment.
- **Capture response status**: "Capture Last Response" correctly reads `response.status` (not `statusCode`) from the last response object.

## 0.9.14 - 2026-02-18

### Added

- **Response HTML preview**: rendered HTML preview in the Response → Body panel with a Raw / Preview toggle (sandboxed iframe). Preview is prepared as soon as an HTML response arrives and the toolbar is shown when the Body tab is active.

### Fixed / Improved

- **Error rendering**: execution/network errors are returned as formatted HTML so the Response tab displays readable error messages (includes stack when available); scrollbars inside the preview are styled for better contrast with the editor theme.
- **Documentation**: updated Request Tester user guide and design docs to document the HTML preview, toolbar behaviour and detection heuristic.

## 0.9.13 - 2026-02-13

### Fixed

- **New Request — allowDuplicatedName**: fixed handling when `allowDuplicatedName` is enabled so creating requests with duplicate names behaves correctly.
- **Save Request (body persistence)**: fixed a bug where the request body was not being saved to disk when persisting a request; body content is now persisted correctly.

## 0.9.12 - 2026-02-12

### Fixed
 - **Shared History Full-Response**: fixed sharing/restore of full-response files — `{entryId}.json` is preserved when sharing and correctly loaded when restoring a shared entry.

## 0.9.11 - 2026-02-12

### Fixed

- **Shared History Deletion**: fixed an issue where deleting shared history entries would not always remove the item from disk or the UI.
- **Shared History Populate/Restore**: fixed populate/restore bug so shared history entries correctly populate the Request Tester form when restored.

## 0.9.10 - 2026-02-11

### Added

- Mustache template highlighting in request body and GraphQL variables editors. Full expressions (including sections, inverse sections, comments, partials and unescaped/triple-stache) are highlighted as an overlay so Monaco's native syntax rules remain intact.
- Per-request percentile statistics (p50, p90, p95, p99) are now computed per run and stored in each request's entry in the run manifest (visible in the Test Suite UI).

## 0.9.7 - 2026-02-05

### Changed

- **Header Normalization**: All HTTP header keys are now automatically converted to uppercase during request execution for improved consistency and compatibility.
- fixed cookie issue, Honor header cookie
- fixed new request issue

## 0.9.6 - 2026-02-05

### Changed

- **Canonical Auth Structure**: Standardized all authentication handling (Basic, Bearer, API Key) to use a canonical nested structure across backend, loader, and test suite logic.
- **Test Suite & Loader**: Updated test suite runner and loader logic to use canonical auth fields, ensuring consistent authentication in all flows.
- **Postman Export Compatibility**:
  - `mapBody` now supports all Postman body modes and uses a `format` property for raw bodies.
  - `mapUrl` now exports the full Postman URL object, including `raw`, `host`, `path`, `query` (with `disabled`), and `variable` fields, matching the v2.1 schema.
  - Query parameters in exported Postman collections now include the `disabled` property if present.
- **Directory Diff Tooling**: Added/used tooling to compare collection directories for content differences, ignoring IDs and excluded files, to ensure export/import fidelity.

## 0.9.5 - 2026-02-04

### Fixed

- **Test Suite Authentication**: Fixed 401 errors when running test suites with authenticated requests. Auth configuration (Basic, Bearer, API Key) now properly passed to request executor.
- **Test Suite Pass/Fail Logic**: When assertions are defined, pass/fail is now determined by assertion results only. Previously, requests with expected error status codes (e.g., 404) were incorrectly marked as failed.
- **Test Suite Empty State**: Fixed "No results yet" message still showing while results were being added.
- **Request Tester Scrolling**: Fixed double scrollbar issues in Scripts tab and Response sections.
- **Request Tester Tests Tab**: Fixed test results bleeding into Sent Request tab due to CSS specificity issue.
- **Request Tester Test Clearing**: Test results now properly clear when switching to a different request.

### Changed

- **Virtual Scroll Height**: Test suite results now use actual container height instead of hardcoded 400px for better responsive layout.

---

## 0.9.4 - 2026-02-01

### Changed

- **Webview SOLID Refactoring**: Request Tester webview completely refactored into modular architecture
  - `main.js` - Entry point, initialization, event binding
  - `message-handler.js` - Handle messages from extension
  - `state.js` - Application state management
  - `elements.js` - Centralized DOM element references
  - `request-builder.js` - Build request configuration from UI
  - `request-executor.js` - Execute requests via extension
  - `request-loader.js` - Load request data into UI form
  - `request-saver.js` - Save request to collection
  - `response-handler.js` - Process and display responses
  - `url-builder.js` - Build URL with variable substitution
  - `form-manager.js` - Manage form inputs
  - `query-params-manager.js` - Manage query parameters table
  - `path-variables-manager.js` - Manage path variables
  - `body-type-manager.js` - Manage request body type selection
  - `monaco-editors-manager.js` - Monaco editor instances
  - `history-renderer.js` - Render request history
  - `cookie-manager.js` - Manage cookies
  - `script-runner.js` - Execute pre/post scripts
  - `agl-object.js` - Script API object (`forge`)
  - `expect-chain.js` - Fluent assertion API
  - `test-results.js` - Test results management
  - `console-capture.js` - Capture console output

### Technical Notes

- Each module now has a single responsibility (SRP)
- Modules are loosely coupled through message passing
- State management centralized in `state.js`
- DOM references centralized in `elements.js`

---

## 0.9.3 - 2026-01-28

  - Support for all HTTP methods (GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD)
  - Query parameters with enable/disable toggle
  - Custom headers with enable/disable toggle
  - Path variables with `{{variableName}}` syntax
  - Pre-request scripts for request preparation
  - Post-response scripts for response processing
  - Configurable timeout (0 = no timeout)
  - SSL certificate verification toggle
  - Follow redirects with configurable options

- **Collections Management**
  - Create, rename, and delete collections
  - Organize requests in nested folders
  - Import Postman collections (v2.1 format)
  - Export collections to Postman-compatible format
  - Tree view with icons for HTTP methods

- **Environment Management**
  - Multiple environments support (dev, staging, prod, etc.)
  - Variable substitution (`{{variableName}}`) in URL, headers, body
  - Environment inheritance for shared variables
  - Local secrets file support (gitignored)
  - Environment variable overrides (persisted to workspace state)
  - Quick environment switching from status bar

- **Response Viewer**
  - Syntax-highlighted response body (JSON, XML, HTML)
  - Response headers table view
  - Cookies table with domain info
  - Response metrics (time, size, status)
  - Color-coded status badges (green 2xx, orange 4xx, red 5xx)
  - Copy response to clipboard

- **Request History**
  - Automatic history saving per request
  - History grouped by context (ticket/branch)
  - Collapsible groups with chevron toggle
  - Resizable sidebar (180px - 500px)
  - Active entry highlighting
  - Duration with comma formatting (e.g., `11,234ms`)
  - Color-coded duration (green <1s, orange 1-5s, red >5s)
  - Delete individual history entries
  - Re-execute past requests with one click

- **Cookie Management**
  - Automatic cookie handling across requests
  - Domain-aware cookie storage
  - Cookie persistence across requests
  - View cookies in response panel

- **Test Suite** (replaces Collection Runner)
  - Select requests from multiple collections
  - Save test configurations for reuse
  - Run selected requests with iterations
  - Configurable delay between requests
  - Performance statistics (P50/P90/P95/P99)
  - Error rate and error breakdown
  - Real-time progress display
  - Detailed results with virtual scrolling

- **Extension API**
  - Public API for VS Code extension integration
  - Execute requests programmatically
  - Access environments and collections
  - Open request tester from external extensions
  - Full TypeScript type definitions

### Technical Notes

- Extracted from AGL Essentials extension for broader audience
- Built with TypeScript and esbuild
- Uses VS Code Webview API for panels
- Storage in workspace `.http-forge` folder
- Supports VS Code 1.99.3+
- Independent VS Code extension
- TypeScript with esbuild bundling
