# Request Tester

The Request Tester is the main UI for building and executing requests from the extension.

## Request line
- **Method**: GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD, TRACE
- **Path/URL**: Absolute URL or relative path resolved against environment variables (supports Express.js route patterns like `:id`)
- **Send**: Executes the request
- **Save**: Saves updates back to the collection
- **Resolved URL preview**: Shows the final executed URL after inline variables, selected environment values, collection variables, dynamic variables, filter/pipe expressions, and auth query params are resolved. Collection/global/environment values written by collection or folder pre-request scripts are reflected after the request has run.

### Example
```
GET {{baseUrl}}/users/:id
```

## Params tab
### Path params
- Automatically detected from `:param` or `{{param}}` patterns
- Values can be literals or `{{variables}}`
- **Enum-driven dropdowns**: When a path parameter has an `enum` array in its `PathParamEntry` metadata, it renders as a select dropdown instead of a text input
- **Combobox mode**: When a path parameter has both `enum` and `oneOf` (e.g. from collision-merged OpenAPI variants), it renders as an editable combobox — an `<input>` with a `<datalist>` providing autocomplete suggestions from the enum values. This allows users to either pick a known value from the dropdown or type a pattern-matched value not in the enum.
- **Validation**: The `pattern` field (regex) is used for blur validation, taking priority over patterns inferred from URL constraints like `:param(regex)`. The `format` field (e.g., `"uuid"`, `"date-time"`) is shown as a tooltip hint but is **not** used as a regex.
- Params metadata (`enum`, `pattern`) takes priority over URL-constraint-derived values

### Query params
- Each row includes an enable/disable checkbox
- Disabled rows are ignored without removing them
- **Enum-driven dropdowns**: Query parameters with an `enum` array in their `KeyValueEntry` metadata render as select dropdowns
- **Combobox mode**: Query parameters with both `enum` and `oneOf` render as an editable combobox (same behavior as path params above)
- **Validation**: The `pattern` field (regex) is used for blur validation. `format` is shown as a tooltip hint.

Example:
```
include = profile
limit = 10
```

## Authorization tab
- **Inherit**: Uses environment or collection auth
- **OAuth 2.0**: Full OAuth 2.0 support with four grant types:
  - Authorization Code (with PKCE — S256 or plain)
  - Client Credentials
  - Password
  - Implicit
  - Token caching, automatic refresh, and secure storage via VS Code SecretStorage
- **Bearer**: Token value for Bearer authentication
- **Basic**: Username and password for Basic authentication  
- **API Key**: Key/value pair, sent in header or query parameter
- **None**: No authentication

Auth settings are properly inherited when running requests in Test Suites.

## Headers tab
- Add/remove headers
- Enable/disable each header row
- Supports `{{variables}}`
- **Enum-driven dropdowns**: Headers with an `enum` array in their `KeyValueEntry` metadata render as select dropdowns
- **Combobox mode**: Headers with both `enum` and `oneOf` render as an editable combobox (same behavior as path params above)
- **Validation**: The `pattern` field (regex) is used for blur validation. `format` is shown as a tooltip hint.

## Body tab
- **JSON**: Monaco editor with formatting
- **form-data**: key/value rows + file input
- **GraphQL**: Dedicated GraphQL body type with query and variables editors (see [GraphQL](#graphql) below)
- **Raw**: plain text
- **None**

Body variables such as `{{token}}` are resolved before the request is sent. For
requests stored in folder format, body content may live in `body.json`; it is
loaded automatically when the request is opened or run.

### Mustache templates
Editors now highlight Mustache templates (e.g. `{{name}}`, `{{#section}}...{{/section}}`, `{{^inverse}}`, `{{!comment}}`, `{{>partial}}`, and unescaped `{{{raw}}}`)
Highlighting overlays the existing Monaco syntax highlighting (JSON/XML/HTML/JS/plaintext) using inline decorations so native language features are preserved.
Works in request body editors and GraphQL variables editor; expressions are highlighted as a whole for readability.

Example JSON body:
```json
{
	"name": "Test User",
	"email": "test@example.com"
}
```

## GraphQL

When you select **GraphQL** as the body type, the body panel shows a dedicated GraphQL editing environment with a tabbed layout — vertical **Query** and **Variables** tabs on the left (matching the Scripts tab pattern) switch between two Monaco editors. The GraphQL toolbar (Fetch Schema, Operation Selector, Schema Explorer toggle) appears in the body-type selector bar.

### Schema Introspection
Click **⟳ Fetch Schema** to execute the standard GraphQL introspection query against the current endpoint URL. All request headers and authentication (including OAuth 2.0 tokens) are sent with the introspection request. Schemas are cached per endpoint URL — subsequent fetches use the cache unless you explicitly re-fetch.

### Context-Aware Auto-Complete
Once a schema is fetched, the query editor provides context-aware completions:
- **Fields**: Type `{` or press Ctrl+Space inside a selection set to see available fields for the current type
- **Arguments**: Type `(` after a field name to see its arguments with types and descriptions. Argument completions are provided both locally (zero-latency) and via the backend completion provider.
- **Enum values**: After an argument name and `:`, enum types show their possible values
- **Directives**: Type `@` for available directives (`@skip`, `@include`, custom directives)
- **Root keywords**: At the top level, get suggestions for `query`, `mutation`, `subscription`, `fragment`
- **Variable types**: In `($var: ...)` definitions, get input types and scalars from the schema

Completions are computed locally from the cached schema for zero-latency suggestions.

### Syntax Highlighting
The query editor uses a custom Monarch tokenizer for the GraphQL language — keywords (`query`, `mutation`, `fragment`, etc.), type identifiers (PascalCase), variables (`$name`), directives (`@skip`), strings (including `"""` block strings), comments (`#`), and numbers are all syntax-highlighted.

### Schema Explorer
Click **🔍** in the toolbar to toggle the Schema Explorer panel. The explorer lives inside the **Query** tab — toggling it on automatically switches to the Query tab. The explorer shows a navigable type tree:
- **Root types**: Query, Mutation, Subscription with their fields
- **Enums, Input Types, Interfaces, Unions, Scalars**: All schema types organized by kind
- **Expand/Collapse**: Click any type or field to expand its children
- **Search**: Filter types by name using the search box
- **Click to Insert**: Click a field name to insert it at the cursor position in the query editor

Deprecated fields are shown with strikethrough styling and a deprecation reason tooltip.

### Operation Selector
When your query document contains multiple named operations (e.g. `query GetUsers { ... }` and `mutation CreateUser { ... }`), a dropdown appears in the toolbar. Select which operation to execute — the `operationName` is included in the request body sent to the server and saved with the request.

## Scripts tab
- Pre‑request and Post‑response scripts
- Script templates are available
- AI completion: press `Ctrl+Shift+Space` for a one-off completion, or enable ghost-text autocomplete with `httpForge.ai.autocomplete.enabled` (trigger via `httpForge.ai.autocomplete.triggerMode`: `aggressive`, `debounced`, or `manual`). Completion uses your configured AI provider (BYOK or Copilot) and caches identical requests.

See: scripts-assertions.md

## Body Schema tab
The Body Schema tab lets you view and edit a JSON Schema definition for the request body. Schemas are stored in `body.schema.json` alongside each request.

### Toolbar
- **Infer from Body** — generates a JSON Schema from the current body content. If you have already sent the request, it prioritizes the resolved body (with variables substituted). Variable placeholders like `{{token}}` are resolved to dummy values before parsing.
- **Generate Example** — creates a sample JSON body from the schema currently shown in the editor. The generated example is written into the Body tab. Works for both saved collection requests and ad-hoc/unsaved requests (e.g. requests opened from external extensions like Spring API Tester). If you edit the schema in the editor, the example reflects your edits.
- **Validate Body** — validates the current body content against the stored body schema and shows errors in the status area.

### Inline metadata (Params / Headers / Query)
Each parameter, header, and query row has an expand toggle that reveals metadata fields: **type**, **description**, **required**, **format**, **enum**, **deprecated**. These annotations are exported as OpenAPI parameter metadata and saved with the request.

When a parameter has extended constraints from an OpenAPI import (or manual entry), the metadata panel also shows a read-only **Constraints** section displaying `pattern`, `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `minLength`, `maxLength`. If the parameter has a `oneOf` array (from merged collision variants), a **Schema Variants** section shows each variant's properties.

> **`format` vs `pattern`**: Per the OpenAPI 3.0 spec, `format` is a semantic keyword hint (e.g., `"uuid"`, `"email"`, `"date-time"`) that tools may ignore. `pattern` is a regex that must be enforced. In the Request Tester, only `pattern` drives blur validation — `format` is displayed as a tooltip label.

## Response Schema tab
The Response Schema tab lets you view and edit response schemas grouped by HTTP status code. Schemas are stored in `response.schema.json` alongside each request.

### Toolbar
- **Infer from History** — reads saved response files from execution history, groups them by status code, and infers a JSON Schema from actual response bodies. Requires that "Save Response" is enabled in settings.
- **Capture Last Response** — takes the most recent response and adds or merges it as a status code entry in the response schema.
- **Generate Example** — generates a sample JSON response from the schema currently shown in the editor, for the active status-code sub-tab. If the schema uses `$ref` references, shared `components` are resolved automatically.

### Status code sub-tabs
When a response schema has multiple status codes (e.g. 200, 400, 404), the tab shows color-coded sub-tabs: green for 2xx, amber for 4xx, red for 5xx. Click a sub-tab to view that status code's schema.

### External schema integration
Third-party extensions (e.g. Spring API Tester) can push `bodySchema` and `responseSchema` via the `openRequestContext` API. These schemas are merged with any saved data and appear in the schema tabs immediately — no manual "Infer" step needed.

## Settings tab
- Timeout
- Follow redirects
- Follow original method on redirect
- Follow auth header on redirect
- Max redirects
- Strict SSL
- TLS options (CA path, client cert/key, PFX, passphrase, SNI servername)
- Host-based certificate mappings
- Decompression

### TLS and certificate usage
- Use **Strict SSL** for server-certificate verification.
- Use TLS options when you need custom CA bundles or mTLS certificates for a request.
- Use host-based certificate mappings when different hosts in the same workspace require different client certificates.
- Paths can be relative to the workspace root or absolute.

## Document tab
The Document tab displays request-level Markdown documentation stored in a `doc.md` file alongside the request's `request.json`.

- **Rendered Markdown**: The `doc.md` content is rendered as HTML with support for headings, lists, tables, code blocks, links, blockquotes, and horizontal rules.
- **Open File button**: Click "Open File" in the toolbar to open the `doc.md` source in a VS Code editor tab for editing.
- **Live reload**: When you save the `doc.md` file in the editor, the Document tab updates automatically.
- **Hidden when empty**: The Document tab button is hidden when the request has no `doc.md` file. It appears automatically when a `doc.md` file is created.

## Auto-reload on file changes
Open Request Tester panels automatically reload when underlying files change on disk:

- **Collection files**: Changes to `request.json`, `body.json`, `doc.md`, scripts, schemas, or any file under the collections directory trigger a full reload of the panel data and a refresh of the Collections tree view.
- **Environment files**: Changes to environment JSON files trigger a reload of resolved environment data in all open panels and a refresh of the Environments tree view.
- **External edits**: This works for edits made in another VS Code tab, an external editor, or via git operations — no manual refresh is needed.

## Send execution flow
1. Resolve environment variables
2. Apply environment headers
3. Run pre‑request script
4. Send HTTP request
5. Run post‑response script
6. Save history entry
7. Render response and tests

## Response viewer
- Status, time, size
- Body (formatted JSON/XML/HTML)
- Headers and cookies tables
- Tests tab with pass/fail/warn summary (warned assertions are shown in amber)
- Console tab for script logs

### HTML preview (Raw / Preview)
- When the response body is HTML (Content-Type indicates HTML or the body looks like HTML), Request Tester prepares an HTML preview and provides a small Raw / Preview toggle in the Response → Body panel.
- Preview renders the response inside a sandboxed iframe (no scripts allowed) so you can view the rendered output safely. The Raw view always shows the original source in the Monaco editor.
- The toolbar is only shown when the Body tab is active; receiving an HTML response while another response tab is selected prepares the preview but does not surface the toolbar until you switch to Body.
- Network or execution errors are presented as a formatted HTML body (includes stack when available) so they render cleanly in the preview. Scrollbars inside the preview are styled for better contrast with the editor theme.

Behavior notes
- Detection: HTML is detected from the Content-Type header or by a simple body heuristic (body starts with "<").
- Safety: iframe is sandboxed (same-origin disabled for scripts) and preview content is injected via srcdoc or document.write fallback.

## History
See: history-shared.md

## Panel lifecycle — loading a new request

When you open a different request in an existing Request Tester panel (via the Collections tree, history sidebar, or extension API), the panel performs a **full reset** before populating the new request data. This ensures no stale state from the previous request leaks through.

### What gets reset

| Area | Reset behavior |
|------|----------------|
| **Params / Headers / Query** | DOM rows cleared, metadata maps (`_paramsMeta`, `_queryMeta`, `_headersMeta`) emptied |
| **Method / URL** | Reset to `GET` / empty, then overwritten by new request |
| **Body** | Body type, raw format, form-data, urlencoded, binary, and GraphQL editors all cleared |
| **Authorization** | All auth types reset — Bearer token, Basic credentials, API Key fields, OAuth2 form fields and cached token all cleared |
| **Scripts** | Pre-request and post-response editors cleared to empty |
| **Settings** | Reset to defaults (timeout 30s, follow redirects, strict SSL, etc.) then merged with request settings |
| **Body Schema / Response Schema** | Editor content, status code sub-tabs, and internal schema data cleared |
| **GraphQL schema** | Cached schema, Monaco completions, explorer tree, operation selector, and status indicator all cleared |
| **Response section** | Body editor, headers/cookies tables, sent request details, test results, and visualizer iframe all cleared |
| **Cookie preview** | Updated from message data or cleared to empty |
| **History sidebar** | Re-rendered from message data or cleared to "No history yet" |
| **Document tab** | Updated from new request's `doc` field |
| **URL preview** | Recalculated after loading |

### Dirty state suppression

During the load cycle, dirty tracking is suppressed (`_suppressDirty` flag). This prevents intermediate form-change events from emitting `dirtyStateChanged` messages to the extension host. After all population is complete, a fresh snapshot is taken and `markClean()` is called — so the panel starts in a clean state with no unsaved changes.

### Save-on-close confirmation

When you close a Request Tester panel that has unsaved changes, a modal dialog appears:

| Button | Behavior |
|--------|----------|
| **Save** | Saves the current request (to collection or suite) |
| **Don't Save** | Discards changes |

This works for both regular collection requests and suite request editors.

### Confirm-before-overwrite

When you open a new request while the current panel has unsaved changes, a unified dialog appears:

| Button | Behavior |
|--------|----------|
| **Save & Continue** | Saves the dirty request, then loads the new one in the same panel |
| **Discard** | Discards changes and loads the new request |
| **Open in New Panel** | Keeps the dirty panel untouched, opens the new request in a fresh panel (hidden at max panel capacity) |
| **Cancel** (Escape) | Does nothing — stays on the current request |

### Dirty state indicators

- **Tab title**: A `●` prefix appears on the tab title when there are unsaved changes (e.g., `● GET /users`), matching VS Code's native editor convention.
- **Save button**: Displays a pulsing highlight (`.has-changes`) for at-a-glance feedback.

## WebSocket and Socket.IO requests

The Request Tester supports three request types: **HTTP**, **WebSocket**, and **Socket.IO**. All three can live in the same collection.

### Request type selector
- The request type selector (HTTP / WebSocket / Socket.IO) drives the composer, not the HTTP method dropdown.
- WebSocket handshakes always use `GET`.

### Saved messages
- Text and binary (Base64 / Hex) payloads.
- Message formats: text, JSON, XML, HTML, binary.
- Socket.IO: event name, additional args, acknowledgement request.

### Frame inspector
- Search, direction filter, wrap, hexdump, diff, copy, save.
- Socket.IO: event listeners, event/args/ack composition, acknowledgement display.

### Connection settings
- Handshake timeout, maximum message size, subprotocols, reconnect attempts/interval.
- Socket.IO: client version (2.x / 3.x / 4.x), handshake path, namespace, auth payload (JSON), transports (WebSocket / polling).
- **Response Wait After Sending** (ms): time to collect inbound frames during a headless run (default 1000; 0 closes immediately).

### Scripts
- Pre-request scripts run before connecting.
- Post-response scripts and `pm.test` assertions run after disconnect, against a JSON transcript.
- Headless runs (collection, suite, CLI, MCP) execute WebSocket/Socket.IO requests and run scripts/assertions against the transcript (`pm.response.code === 101`).

### Persistent frame history
- Frames are persisted with the request. Use **Load history** in the frame inspector to restore them.

### Headless execution
Raw WebSocket and Socket.IO requests execute in the collection runner, suite executor, CLI, and MCP. A run sends saved messages, collects inbound frames for the configured response wait, and runs pre-request/post-response scripts and `pm.test` assertions against a JSON transcript.

See [WebSocket examples](../reference/websocket-examples.md) for sample requests.
