# HTTP Forge Extension (VS Code) Guide

This guide is written for VS Code extension users. It covers the full workflow: configuration, collections, request tester, environments, scripts, history, and suites.

## 1) Install and open
1. Install the HTTP Forge extension from VS Code Marketplace.
2. Open your workspace folder.
3. Create `.http-forge/http-forge.config.json` in the workspace root.

See: configuration.md

## 2) Configure storage (required)
HTTP Forge uses `storage.root` as the main workspace for collections, environments, flows, and suites. History and results are saved separately.

Recommended:
- Keep `storage.history` and `storage.results` in a gitignored cache folder.
- Keep `storage.root` inside your repo so collections and environments are versioned.

See: configuration.md

## 3) Collections and requests
### Create a collection
1. Open the HTTP Forge sidebar.
2. Click **+** → **New Collection**.
3. Name the collection.

### Create folders
Use folders to group related requests.

### Create a request
1. Right‑click a collection or folder → **New Request**.
2. Set the method and URL/path.
3. Configure params, headers, body, auth, scripts, and settings.
4. Click **Save**.

Example URL:
```
{{baseUrl}}/users/:id
```

### Duplicate a collection, folder, or request
Right-click any item in the Collections tree and select **Duplicate**. Enter a name for the copy.

- **Collection**: Copies the entire collection including all folders, requests, scripts, schemas, and documentation files.
- **Folder**: Copies the folder and all nested requests within the same collection.
- **Request**: Copies the request into the same folder.

### Naming tips
- Use stable request names for codegen and Playwright.
- Avoid duplicate names in the same folder.

See: collections-requests.md

## 4) Request Tester
The Request Tester is the primary execution UI.

### Request line
- Method selector
- URL/path input
- Send and Save buttons
- Resolved URL preview below the request line shows the final URL after environment, collection, dynamic, filter, and auth variables are resolved. Values written by collection/folder pre-request scripts appear after the request has run.

### Params tab
- Path params are auto‑detected from `:param` and `{{param}}` patterns.
- Query params are editable rows with enable/disable toggles.

### Authorization tab
- Inherit
- OAuth 2.0 (Authorization Code + PKCE, Client Credentials, Password, Implicit)
- Bearer token
- Basic auth
- API Key (header or query)

### Headers tab
- Add and toggle headers on/off without removing them.

### Body tab
- JSON
- form-data
- GraphQL (tabbed Query + Variables editors with schema introspection, auto-complete, and Schema Explorer)
- raw text
- none

The Response viewer (Body tab) also supports an HTML Preview for rendered responses — use the Raw/Preview toggle to switch between source and rendered views.

### Scripts tab
- Pre‑request and Post‑response script editors
- Template snippets available

### Settings tab
- Timeout
- Redirect handling
- SSL verification
- TLS configuration (CA/client cert/PFX)
- Decompression

### Document tab
- Rendered Markdown view of the request's `doc.md` file
- "Open File" button to edit in VS Code
- Live reload on save

Open panels auto-reload when collection or environment files change on disk.

See: request-tester.md

## 5) Environment selection and variables
HTTP Forge resolves variables using `{{variableName}}` syntax. Variables can be defined at multiple scopes:
- Global (workspace)
- Environment (persisted to workspace state)
- Collection

Use the environment dropdown to switch contexts. The resolved environment also controls default headers and credentials.

Example variable use:
```
Authorization: Bearer {{authToken}}
```

See: environments-variables.md

## 6) Scripts and assertions
Scripts run in two phases:
- Pre‑request: modify request, set variables
- Post‑response: validate response, assert expectations

You can use any of the three interchangeable aliases — `pm`, `ctx`, or `hf` — in both Request Tester scripts and Test Suite flow conditions (`if`/`switch`/`for`/`while`):

```javascript
pm.variables.get('token')
ctx.variables.get('token')
hf.variables.get('token') // all equivalent
```

> `agl` is the legacy name for `hf` and remains accepted for backward compatibility.

Common APIs (shown with `ctx`, same under `pm`/`hf`):
- `ctx.request`, `ctx.response`
- `ctx.variables`, `ctx.environment`, `ctx.collectionVariables`, `ctx.globals`
- `ctx.test()`, `ctx.expect()`
- `ctx.sendRequest()` for chained calls

See: scripts-assertions.md

### Custom modules
Scripts can `require()` modules installed in your workspace and built‑in libraries.

See: custom-modules.md

## 7) Response viewer
After sending a request you can inspect:
- Status, time, size
- Response body (formatted)
- Headers and cookies
- Tests results
- Console output (script logs)

## 8) History and shared history
- Every request execution is saved to history.
- History is grouped by ticket/branch and collapsible.
- Click an entry to restore its request state.
- Share entries into `storage.root/shared-histories` with a tag.
- Rename shared groups from the header.

See: history-shared.md

## 9) Test suites
Suites let you run flow-based scenarios across collections using node graphs (`request`, `script`, `if`, `switch`, `for`, `while`, `block`).

Key features:
- Flow-tree editing with branch controls
- Iterations
- Pass/fail summary
- Performance stats (P50/P90/P95/P99)
- Directory-based storage — `{suite-id}/suite.json` (legacy flat files auto-migrate)
- Inline or external scripts/blocks — `scripts/*.js`, `blocks/*.block.json`
- Monaco inline script editor with `pm`/`hf` API and `{{variable}}` IntelliSense
- Lazy external block loading, with an independent block editor panel that refreshes its parent on save

See: [test-suites.md](test-suites.md) — including the [node reference](test-suites.md#node-reference) for each node type, its fields, and when to use it.

## 10) Import/Export
Import and export Postman‑compatible collections.

See: import-export.md

## 11) AI Features

HTTP Forge integrates with **GitHub Copilot** by default. You can also use your own API keys (BYOK) via **HTTP Forge: Configure AI Provider (BYOK)** — supports OpenAI, Anthropic, and custom OpenAI-compatible endpoints. Every AI surface (architect, QA check, MCP server AI tools, env/collection enhancement, script completion, mock generation) resolves the configured provider first.

### Generate Collection from curl (AI)

Parse a curl command into a collection with method, URL, headers, query params, and body already filled in.

Command Palette → `HTTP Forge: Generate Collection from curl (AI)` — paste a curl command and HTTP Forge creates the collection.

### Enhance Collection with AI

Fills in realistic example request bodies and `pm.test()` assertion scripts for every request. Offered as an optional step during import:

- **Import Collection** (Command Palette → `HTTP Forge: Import Collection`) — after selecting a Postman JSON file, choose **✨ Yes, enhance with AI** when prompted.
- **Import OpenAPI Spec** (Command Palette → `HTTP Forge: Import OpenAPI Spec`) — same prompt after the spec loads.

Requests that already have both a body and a test script are skipped.

Structural cleanup (duplicate names, whitespace, identical method+URL merges, empty folders, URL-segment folder grouping, name ordering) is available through the MCP `suggest_structural_improvements` / `apply_structural_improvements` tools; suggestions are applied only after review.

### Suggest Env Variables (AI)

Scans every header, query parameter, URL segment, and request body in a collection for hardcoded values (API keys, Bearer tokens, base URLs, tenant IDs) and proposes `{{ENV_VAR}}` replacements.

- **Collection Editor** — Open a collection → **Overview** tab → **✨ Suggest Environment Variables**.
- **Collections tree** — Right-click a collection → **Suggest Env Variables (AI)**.
- **Command Palette** → `HTTP Forge: Suggest Env Variables (AI)`.

Applied replacements update the collection in place and write the original values to the active environment. A heuristic (non-AI) mode is also available if Copilot is not active.

### Request Tester — AI features

All of the following are available in the **Request Tester** panel when a request is open.

#### ✨ Scan (hardcoded value detection)

Toolbar button next to the request URL — detects hardcoded values in the current request (headers, query params, body) that should become environment variables. Results appear inline below the request line.

#### ✨ Generate body

In the **Body** tab, click the **✨** button next to the body type selector. Type a description of the payload (e.g. *"a create-user request with name and email"*) and Copilot writes the JSON body.

#### ✨ Generate with AI — scripts

In the **Scripts** tab, both the pre-request and post-response editors have a **✨ Generate with AI** button. Describe what the script should do and Copilot writes it.

#### Response toolbar (appears after any response)

After sending a request, an AI toolbar appears above the response body:

| Button | What it does |
|---|---|
| **✨ Explain** | Plain-English explanation of the response — status, headers, body fields |
| **📋 Contract Tests** | Generates `pm.test()` assertions for every field in the response JSON |
| **⬆ Extract Vars** | Extracts response fields to environment variables via `pm.environment.set()` scripts |
| **{ } TS Types** | Generates TypeScript interfaces from the response JSON |
| **↔ Compare** | Diffs the current response against the previous response for the same endpoint |
| **💬 Chat** | Opens the embedded AI chat panel (see below) |

#### 💬 AI Assistant chat

Click **💬 Chat** in the response toolbar to open a persistent, multi-turn chat panel scoped to the current request and response. The generated prompt is shown in an editor first so you can review or modify it before sending it to GitHub Copilot. Any relevant request or response context is attached directly to the Copilot session instead of relying on fragile `#file:` references.

Every message is sent to GitHub Copilot with an automatic context preamble containing:

- The request endpoint (`METHOD URL`)
- Last response status code
- Response `Content-Type`
- Response body (first 800 characters)

This means you can ask questions like *"Why did this return a 401?"* or *"Write a pm.test() that checks every field in this response"* without copy-pasting anything. The chat history is preserved within the session and can be cleared with the 🗑 button.

#### ✨ Enhance with AI — assertion suggestions

After a response, HTTP Forge automatically suggests `pm.test()` snippets when no assertions exist. The suggestion banner has an **✨ Enhance with AI** button — clicking it sends the snippets to Copilot to generate smarter, context-aware assertions.

### BYOK (Bring Your Own Key)

Use your own AI provider instead of (or in addition to) Copilot:

1. Command Palette → `HTTP Forge: Configure AI Provider (BYOK)`
2. Select provider: **openai**, **anthropic**, or **custom**
3. Enter your API key (stored securely in VS Code SecretStorage)
4. For custom endpoints, enter the base URL

All AI features (suggest assertions, explain, fix test, generate script, architect, QA check, MCP server AI tools, mock generation, inline autocomplete) use your configured provider when one is set, and fall back to Copilot otherwise. Settings live under `httpForge.ai.*` (`provider`, `model`, `customBaseUrl`).

### Inline Autocomplete

AI ghost-text completion is available in script editors when enabled:

- `httpForge.ai.autocomplete.enabled` — `false` by default.
- `httpForge.ai.autocomplete.triggerMode` — `aggressive` (suggest as you type), `debounced` (default, ~300 ms pause), or `manual` (only via the explicit action).

With autocomplete enabled, Monaco registers an inline completion provider in the Request Tester's script editors and the Test Suite flow script editor, and the VS Code `InlineCompletionItemProvider` covers `scripts/*.js` files opened in the editor. Identical requests (script type + cursor line + content hash) are served from an in-memory cache.

You can always trigger a completion manually in a script editor with `Ctrl+Shift+Space` (**AI Complete Script**), regardless of the trigger mode.

### AI Test Coverage Report

Command Palette → `HTTP Forge: Show Test Coverage Report` — opens a visual dashboard showing:
- Total endpoints, tested count, untested count, coverage percentage
- Coverage heatmap (green = tested, red = untested)
- Coverage trend over time from stored run manifests
- Per-endpoint details table
- **Export HTML** button that writes the same self-contained dashboard to a file

Coverage is computed by the shared core module, so endpoint matching (suite request references by collection/request id, with a method+name fallback) matches CLI/MCP coverage analysis.

### Agent Skills

Reusable AI workflow templates stored in `.http-forge/skills/`. Default skills include:
- **generate-tests**: Generate test assertions from response
- **create-collection**: Create well-structured collection
- **diagnose-failure**: Diagnose and fix failing tests
- **ci-setup**: CI/CD pipeline setup
- **create-test-suite**: Sanity/regression/smoke/E2E test suites
- **maintain-test-suite**: Drift-check and regenerate suites safely
- **safe-suite-regeneration**: Regenerate stale suites while preserving hand-edited assertions
- **bump-collection-version**: Update collection versions and suite pins

Command Palette → `HTTP Forge: Skills (AI Agent)` lets you browse and open a skill, or create a new one (a markdown file with `name` and `description` frontmatter). README files under the skills folder are ignored.

AI agents can list and load skills via MCP (`list_skills`, `get_skill`) or CLI (`http-forge skills list/run`). Skills are also appended to the workspace knowledge context in AI prompts, so every grounded AI call can use them.

### AI Mock Server

Command Palette → `HTTP Forge: Start Mock Server` — choose how to build the mock routes:
- **From a collection** — one route per request (method + URL path; JSON request bodies become example responses; `{{base_url}}` template variables are stripped).
- **From a natural-language description (AI)** — describe the API and the configured provider generates realistic JSON responses.
- **From an OpenAPI spec file (AI)** — pick a JSON/YAML spec and the provider generates mock responses for its endpoints.

Pick a port, then the server starts from the shared core mock module. Routes match method + path (`:param` / `{param}` segments match any non-empty value), include CORS headers and `OPTIONS` preflight, and return 404 JSON for unknown paths. A status-bar item shows the active port and can stop the server (`HTTP Forge: Stop Mock Server`).

### AI via MCP (agent mode)

When the MCP server is running, AI agents (Claude, Copilot in agent mode) can trigger collection enhancement and env var scanning autonomously via `ai_suggest_env_vars` and `ai_enhance_collection`. See [MCP Server](mcp-server.md#agentic-ai-tools--env-scanning-and-collection-enhancement).

## 12) Discover APIs

HTTP Forge can scan a backend project **from source code** (no OpenAPI involved) and surface its endpoints in a **Discovered APIs** tree view.

Supported frameworks: Express, NestJS, Fastify, Lambda, Spring (Java), and FastAPI (Python).

**Run a scan:**
1. Open the workspace folder containing the backend project.
2. Run the **HTTP Forge: Discover APIs** command from the command palette.
3. The **Discovered APIs** view (in the HTTP Forge activity bar) lists endpoints grouped by framework.

Each endpoint row shows `METHOD path`, the confidence, and the source file:line. Hover for full details (framework, confidence, params).

**What you can do next:**
- From the CLI, turn the discovered endpoints into a runnable test suite:
  ```bash
  http-forge generate-suite --path ./backend --collection "My API"
  http-forge generate-workflow --path ./backend --collection "My API"
  ```
- Check whether the project has drifted since a prior scan:
  ```bash
  http-forge drift --path ./backend
  ```

## Tips
- Keep history/results out of version control.
- Use collection variables for defaults.
- Use scripts for advanced validations and chained flows.
