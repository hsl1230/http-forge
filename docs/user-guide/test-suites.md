# Test Suites

Test suites let you run multi-step API scenarios as a flow graph with summary results.

## Create a suite
1. Create a suite under `storage.root/suites`.
2. Build the flow with nodes — see [Node reference](#node-reference) for each type:
   - request
   - script
   - if / elseif / else
   - switch / case / default
   - for / while
   - block
3. Save the suite.

Legacy suites that only contain a flat `requests` list are automatically migrated to `nodes` when loaded.

## Suite and request descriptions

Document what a suite validates and what each request node does in the flow.

### Suite description
- Click the **Click to add description...** placeholder in the header.
- A dropdown textarea opens as an overlay.
- **Save**: click outside or press `Ctrl+Enter`.
- **Cancel**: press `Escape`.

### Request-node description
- Request nodes in the flow can include a description line below the name.
- Use it to explain each step, for example setup, auth bootstrap, or validation intent.

Descriptions are persisted in the suite JSON and copied when duplicating a suite.

## Flow editing

Suites are edited as a tree flow in the left panel.

### Add nodes
Use the add action on a parent (or root) to insert a node.

For non-request nodes, the edit dialog opens immediately after creation so conditions/scripts can be configured without extra clicks.

### Branch lifecycle controls
- `if` nodes: add/remove `elseif`, add/remove `else`
- `switch` nodes: add/remove `default`

### Reorder and structure
- Drag and drop to reorder nodes and move request nodes across branches.
- Collapse/expand nodes to keep large suites manageable.

## Node reference

A suite is an ordered tree of nodes. Every node has a `type`, the common fields
below, and type-specific fields. Nodes run top-to-bottom; container nodes run
their children in order.

| Node | Type picker | Use it for | Children |
|---|---|---|---|
| `request` | **Request** | Call a request from a collection | — |
| `script` | **Script** | Setup/teardown, variables, small transforms | — |
| `block` | **Block** | Group a sub-flow under one label | `nodes` |
| `if` | **If / Else** | Branch on a condition | `then` / `elseif` / `else` |
| `switch` | **Switch** | Route on one value | `cases` / `default` |
| `for` | **For Loop** | Counted/repeat loop with init/condition/update | `nodes` |
| `while` | **While Loop** | Poll or loop while a condition is true | `nodes` |

### Common node fields

| UI label | JSON field | Behavior |
|---|---|---|
| **Label** | `name` | Display name in the flow tree. |
| **Guard Condition** (skip if false) | `condition` | JavaScript boolean expression evaluated **before** the node. When false, the node and its children are skipped. |
| **Disable / Enable** (⋯ menu) | `enabled` | `false` skips the node without deleting it. Default `true`. |
| — | `id` | Optional stable node id used by the editor. |

Evaluation order is `enabled` first, then `condition`, then the node's own
logic. The guard condition is separate from an `if` node's branch condition and
a `for` node's loop condition. Conditions and scripts use the `pm`, `ctx`, and
`hf` aliases — see [Scripts & Assertions](scripts-assertions.md).

The flow-tree **⋯** menu also provides **Edit**, **Remove**, and for request
nodes **Open Original** and **Reset to Collection**. Branch controls appear on
the tree: **+ Add Else If**, **+ Add Else**, **+ Add Case**, **+ Add Default**.

### `request` — run a collection request

Type picker: **Request** — “Run a request from a collection”.

Use a request node to call any request from a collection. The node stores a
reference (`collectionId`, `requestId`, name, method), not a copy of the request.
The node editor shows the reference read-only; use **Open Request Tester Editor**
to customize the suite-local copy (URL, params, headers, body, auth, scripts,
settings) and **Save to Suite**. Customizations are stored under
`<suite-dir>/<request-slug>/` and are used by suite runs without changing the
source collection request.

| Field | JSON | Notes |
|---|---|---|
| Request reference | `request.collectionId`, `request.requestId`, `request.name`, `request.method` | Required. |
| Suite-local copy | `request.slug` | Folder slug for the customized copy. Contains `request.json` plus `scripts/pre-request.js` and `scripts/post-response.js`. Optional. |
| Display metadata | `request.collectionName`, `request.folderPath`, `request.description` | Cached for display. |
| Per-request enabled flag | `request.enabled` | Legacy flag; the node-level `enabled` is the normal toggle. |

```json
{
  "id": "r-login",
  "type": "request",
  "name": "Login",
  "request": {
    "slug": "login",
    "collectionId": "auth_mwxauth00001",
    "collectionName": "auth",
    "requestId": "auth_forgerock_login_request",
    "name": "FORGEROCK - Login Request",
    "method": "GET"
  }
}
```

#### Request scripts

Per-request scripts live with the request itself. Edit the request via
**Open Request Tester Editor** and click **Save to Suite**. HTTP Forge writes
the customized request to `<suite-dir>/<slug>/request.json` and its scripts to:

```
<suite-dir>/<slug>/scripts/
|-- pre-request.js
`-- post-response.js
```

On load, these files are read back into the request as `request.scripts`, so
every runner executes them exactly like a collection request's scripts
(`pm.request` in pre-request, `pm.response` in post-response). This is the only
per-request script location; suite request nodes do not carry inline script
fields.

Use a `script` node for suite-level setup, teardown, or variable capture (for
example, a `phase: "post"` script that reads `pm.response` after the preceding
request). Put response assertions in the request's own post-response script so
they count toward the request result. See the `script` node section below.

Where suite files live:

| What | Location |
|---|---|
| Request pre/post scripts | `<suite-dir>/<request-slug>/scripts/pre-request.js`, `post-response.js` |
| External script node | `<suite-dir>/scripts/<script-ref>.js` |
| External block | `<suite-dir>/blocks/<block-ref>.block.json` |

### `script` — run JavaScript

Type picker: **Script** — “Run a script (pm.variables, pm.environment …)”.

Script nodes run JavaScript in the suite flow. Use them for setup/teardown,
building request data, storing values for later requests, logging, and small
transformations.

| Field | JSON | Notes |
|---|---|---|
| **Storage** | `storage` | `inline` (default) stores the code in `suite.json`; `external` stores it in `<suite-dir>/scripts/<ref>.js`. |
| **Script Ref** | `scriptRef` | External file reference. `login-helper`, `login-helper.js`, and `scripts/login-helper.js` all resolve to `scripts/login-helper.js`. |
| **Inline Script** | `script` | Inline source (string or string array) shown in the Monaco editor. |
| **Phase** | `phase` | `pre` (default) or `post`. |

```json
{
  "id": "s-setup",
  "type": "script",
  "name": "Build scenario variables",
  "phase": "pre",
  "script": [
    "pm.variables.set('requestId', String(Date.now()));"
  ]
}
```

```json
{
  "id": "s-helper",
  "type": "script",
  "name": "Login helper",
  "storage": "external",
  "scriptRef": "scripts/login-helper.js",
  "phase": "pre"
}
```

- **Inline ↔ External:** switching to External moves the editor content into
  `scripts/<ref>.js`; switching back to Inline moves the file content into the
  node and deletes the external file when the suite is saved.
- **External scripts are the source of truth.** Edit them in the VS Code editor
  (the **Open** button opens `scripts/<ref>.js`), and they load on demand.
- **Phase:** `pre` (default) and `post` select the context: `pre` runs before
  the next request, `post` runs with the last response (`pm.response`). In every
  runner (VS Code, CLI, and MCP), a `post` script node sees the most recent
  response; if no request has run yet, `pm.response` is undefined. Put response
  assertions in the request's post-response scripts when they must always run
  immediately after that request.

### `block` — group nodes

Type picker: **Block** — “Group nodes together”.

A block groups child nodes under one label and one result group. It is a
grouping scope, not a loop or conditional: its children run once, in order.
Use it for reusable setup/teardown sections or to keep a large sub-flow out of
`suite.json`.

| Field | JSON | Notes |
|---|---|---|
| **Label** | `name` | Required display label; also used as the result group label. |
| **Storage** | `storage` | `inline` (default) keeps children in `suite.json`; `external` stores them in `<suite-dir>/blocks/<ref>.block.json`. |
| **Block Ref** | `blockRef` | External file reference. `setup`, `setup.block.json`, and `blocks/setup.block.json` all resolve to `blocks/setup.block.json`. |
| Children | `nodes` | Child flow nodes. Empty in `suite.json` for an unexpanded external block. |

```json
{
  "id": "b-setup",
  "type": "block",
  "name": "Setup",
  "nodes": [
    { "type": "script", "name": "Seed variables", "script": "pm.variables.set('step', 'setup');" }
  ]
}
```

```json
{
  "id": "b-setup",
  "type": "block",
  "name": "Setup",
  "storage": "external",
  "blockRef": "blocks/setup.block.json",
  "nodes": []
}
```

An external block file is `{ "id": "setup", "name": "Setup", "nodes": […] }`.
External blocks are lazy-loaded: they are collapsed by default, load when
expanded or executed, and the **Open** button opens the block file in its own
Test Suite panel. Saving there writes the block file and refreshes the parent
panel. Switching back to Inline moves the children into `suite.json` and
deletes the block file on save.

### `if` / `elseif` / `else` — branch

Type picker: **If / Else** — “Conditional branch on a JS expression”.

The `if` expression is evaluated once. The first truthy branch runs:
`if` → each `elseif` in order → `else`. Only one branch runs; if none match,
execution continues after the node.

| Field | JSON | Notes |
|---|---|---|
| **Condition** | `if` | JS expression for the main branch. Required. |
| Then branch | `then` | Nodes run when the condition is true. Required. |
| Else-if branches | `elseif` | Array of `{ "condition": "…", "nodes": […] }`. Add with **+ Add Else If**. |
| Else branch | `else` | Nodes run when no branch matches. Add with **+ Add Else**. |

```json
{
  "id": "if-login",
  "type": "if",
  "name": "Login succeeded?",
  "if": "pm.variables.get('loginStatus') === '200'",
  "then": [
    { "type": "request", "request": { "collectionId": "content", "collectionName": "content", "requestId": "get_favorites", "name": "Get favorites", "method": "GET" } }
  ],
  "elseif": [
    { "condition": "pm.variables.get('loginStatus') === '401'", "nodes": [] }
  ],
  "else": [
    { "type": "script", "name": "Mark login failed", "script": "pm.variables.set('loginFailed', 'true');" }
  ]
}
```

The node-level **Guard Condition** is evaluated before the `if` node; if it is
false, the whole `if`/`elseif`/`else` structure is skipped.

Flow conditions are evaluated against suite variables, the environment, globals,
and the `pm`/`ctx`/`hf` aliases. `pm.response` is only available inside a
request's post-response script — to branch on a response, store the value first
(for example `pm.variables.set('loginStatus', String(pm.response.status));` in
the login request's post-response script) and compare that variable in `if`,
`switch`, `for`, `while`, or a guard condition.

### `switch` — multi-branch

Type picker: **Switch** — “Multi-branch switch on a JS expression”.

The switch expression is evaluated once, then cases are checked in order.
A case matches when:

- it has `equals`, and the expression result is strictly equal to it; or
- it has no `equals`, and its `condition` expression is truthy.

The first matching case runs; otherwise `default` runs; otherwise execution
continues after the node.

| Field | JSON | Notes |
|---|---|---|
| **Switch Expression** | `expression` | JS expression evaluated once. Required. |
| Cases | `cases` | Array of `{ "equals"?: …, "condition"?: "…", "nodes": […] }`. Add with **+ Add Case**. |
| Default branch | `default` | Nodes run when no case matches. Add with **+ Add Default**. |

```json
{
  "id": "sw-role",
  "type": "switch",
  "name": "Role routing",
  "expression": "pm.variables.get('role')",
  "cases": [
    { "equals": "admin", "nodes": [] },
    { "condition": "pm.variables.get('isEditor') === 'true'", "nodes": [] }
  ],
  "default": []
}
```

### `for` — counted loop

Type picker: **For Loop** — “Init / condition / update loop”.

| Field | JSON | Notes |
|---|---|---|
| **Init Script** | `init` | Runs once before the loop. String or string array. |
| **Loop Condition** | `loopCondition` | JS expression evaluated before each iteration. |
| **Update** | `update` | Runs after each loop body. String or string array. |
| **Max Iterations** | `maxIterations` | Safety cap. Default `100`, clamped to 1–10,000. |
| Body | `nodes` | Nodes executed on each iteration. |

```json
{
  "id": "for-retry",
  "type": "for",
  "name": "Retry 3 times",
  "init": ["pm.variables.set('i', 0);"],
  "loopCondition": "Number(pm.variables.get('i')) < 3",
  "update": ["pm.variables.set('i', Number(pm.variables.get('i')) + 1);"],
  "maxIterations": 100,
  "nodes": [
    { "type": "script", "name": "Attempt", "script": "pm.variables.set('attempt', pm.variables.get('i'));" }
  ]
}
```

There is no implicit loop counter: set and update your own variable in
`init`/`update`. Prefer **Loop Condition** (`loopCondition`); for legacy suites
the executor falls back to the node's `condition` when `loopCondition` is empty,
but the UI’s Guard Condition and Loop Condition are different fields. The loop
stops when it exceeds `maxIterations` (the headless runner reports an error).

### `while` — conditional loop

Type picker: **While Loop** — “Loop while a JS expression is true”.

| Field | JSON | Notes |
|---|---|---|
| **Loop While** | `while` | JS expression evaluated before each iteration. Required. |
| **Max Iterations** | `maxIterations` | Safety cap. Default `100`, clamped to 1–10,000. |
| Body | `nodes` | Nodes executed on each iteration. |

```json
{
  "id": "while-ready",
  "type": "while",
  "name": "Poll until ready",
  "while": "pm.variables.get('status') !== 'READY'",
  "maxIterations": 20,
  "nodes": []
}
```

A loop that exceeds `maxIterations` stops (the headless runner reports an
error). Use a `script` node inside the body (or a request’s post-response
script) to update the variable the condition reads.

### Execution order and skipping

- `enabled: false` → the node and its children are skipped.
- Guard `condition` false → the node and its children are skipped.
- `block` → runs its children once, in order.
- `if` / `switch` → evaluates the expression and runs only the selected branch.
- `for` / `while` → runs the body repeatedly, subject to `maxIterations`.
- `request` → runs the referenced collection request.
- `script` → runs the inline or external script.

## Run a suite
1. Select a suite.
2. Run it from the suite runner.
3. Review results in `storage.results`.

> **Security note:** Suite result files automatically redact sensitive headers (`Authorization`, tokens, cookies) and body fields (passwords, secrets, API keys) before writing to disk. See [Security & Sensitive Data](security.md).

## Run a collection or folder

You do not need to create a suite first to run grouped requests.

- **Run Collection**: right-click a collection and select **Run Collection**.
- **Run Folder**: right-click a folder and select **Run Folder**.

Both actions open the suite runner backed by a temporary suite. The temporary suite is not saved unless you choose to save it.

**Run Folder is recursive** and includes nested subfolders.

> Folder path note: when a folder name itself contains `/`, HTTP Forge still treats it as a single folder name. In user-facing displays, separate folder levels with ` / `, for example `agl-page-composition / TRAY/EPG / AVS5-5304 - TRAY/EPG`.

## Performance testing a single request

Right-click any request in the **Collections** tree and select **Run Performance Test**.

HTTP Forge creates a temporary suite pre-built for load testing:

```
[ + add login/auth step here (optional) ]
┌─ for hf.variables.get("__i") < 100 ────────────────┐
│   POST /api/orders                                 │
└────────────────────────────────────────────────────┘
```

- The request runs **100 times** inside a `for` loop node:

  - **Init:** `hf.variables.set("__i", 0)`
  - **Condition:** `hf.variables.get("__i") < 100` (editable – any of `pm`/`ctx`/`hf` works: `pm.variables.get("__i") < 100` and `ctx.variables.get("__i") < 100` are equivalent)
  - **Update:** `hf.variables.set("__i", hf.variables.get("__i") + 1)`
  - **Max iterations:** `100` (safety cap; also editable)

  Internally `__i` is the loop counter – the double underscore avoids collisions with user variables named `i`. The executor logs `for-init`, `for-loop-enter`, `for-loop-update`, and `for-loop-exit` with the current `__i` value; if you change the condition to use `pm` or `ctx`, the same `__i` slot is used.
- You can prepend a login request **above** the loop before running, so each loop iteration reuses the authenticated session.
- The loop count, condition, `init`/`update` scripts, and `maxIterations` are all editable in the flow node editor – for example change `< 100` to `< 1000` for a larger load.
- Statistics (P50/P95/P99, pass rate, error breakdown) appear in the **Statistics** tab after the run. The run summary is `100 requests × 1 iterations = 100 total`; suite-level `iterations` remain `1` because the repetition is owned by the `for` node.

Save the suite to reuse or share the performance test scenario.

> **Troubleshooting:** if a `for` loop exits immediately with `0 passed, 0 failed` and the Test Suite output shows `for-loop-exit completedLoops=0`, check that the condition uses a supported alias (`pm`/`ctx`/`hf`) and reads `__i` (not `i`). Versions before 0.16.38 evaluated `hf.*` in `for` conditions as `undefined` – upgrade to 0.16.38+ or switch the condition to `pm.variables.get("__i") < N` as a workaround.

### Save a collection/folder run as a suite
1. Make any edits you want in the temporary suite.
2. Close the panel and choose **Save** (or use the save action).
3. The suite is written to `storage.root/suites` and appears in the **Test Suites** tree.

## Request customization inside suites

You can edit request nodes in a suite without modifying the source collection request.

### Edit a suite request
1. In the flow tree, open the `...` menu on a request node.
2. Select **Edit** to open the dedicated suite request editor panel.
3. Update URL, params, headers, body, auth, scripts, or settings.
4. Click **Save to Suite**.

Customized requests show a colored indicator in the flow.

### Open original collection request
1. In a request node menu, select **Open Original**.
2. The source collection request opens in a normal Request Tester panel.

### Reset to collection version
1. In a modified request node menu, select **Reset to Collection**.
2. The suite-local customization is discarded.

### Duplicate a suite
Right-click a suite in the **Test Suites** tree and select **Duplicate**.

The duplicate includes:
- flow nodes and ordering
- run configuration (iterations, delay, stop-on-error, load persisted environment values, use persistent cookie jar)
- suite description
- suite request customizations (body, headers, auth, scripts)

### What is restricted in suite edit mode
- **Body Schema** and **Response Schema** tabs are hidden
- **Document** tab is hidden
- OpenAPI metadata toggle buttons are disabled
- request history sidebar is hidden

### Suite storage layout for customized requests
Each customized request is stored under the suite directory:

```
suites/<suite-id>/<request-slug>/
|-- request.json
`-- scripts/
    |-- pre-request.js
    `-- post-response.js
```

These `scripts/pre-request.js` and `scripts/post-response.js` files are the
request's own scripts (`request.scripts`). Suite request nodes do not carry
separate inline script fields; use a `script` node for suite-level logic.

Suite requests execute the suite's embedded request copy (URL, params,
headers, auth, and request scripts), not the live collection version. The body
is re-hydrated from the source collection when the request has an external
`body.json`, so a body edited in the collection is picked up by suite runs. If a
request was already loaded before `body.json` was added, reopen it or refresh
collections first.

## Save on close

Both the suite flow panel and the suite request editor track unsaved changes.

- **Test Suite panel**: prompts to save or discard suite changes
- **Suite request editor**: uses the same save-on-close behavior as Request Tester

## Run history

The **History** tab shows past suite runs with pass rate, duration, and status.

### Load a historical run
Click **Load** on an entry to populate Results and Statistics.

### Delete a historical run
Click **Delete** to permanently remove that run from disk.

## Authentication in suites
Suites support all auth types used by requests:
- Inherit
- OAuth 2.0
- Bearer
- Basic
- API Key

## Pass/fail logic

### With assertions
When assertions exist, pass/fail is determined by assertion results. HTTP Forge also supports a fourth assertion outcome, **warned**, via `pm.test.warn(name, fn?)`: warned assertions count as passed, never fail the request or run, and appear as amber `⚠` indicators in the panel, HTML report, and `run-summary.md`. Pass rate is `(passed + warned) / totalRequests`.

```javascript
ctx.test('Invalid ID returns 404', () => {
    ctx.expect(ctx.response.status).to.equal(404);
});
```

### Without assertions
When no assertions exist:
- **Pass**: status 200-302
- **Fail**: all other status codes

## Request count estimation and live progress

Suite runs estimate total request count before execution, then refine it live while flow decisions are resolved.

### Initial estimate (simple)
- `request`: `1`
- `script`: `0`
- `block`: sum of children
- `if`: max of `then` / `elseif[]` / `else`
- `switch`: max of `cases[]` / `default`
- `for` / `while`: `(estimated body count) x (estimated loop iterations)`

The per-iteration estimate is multiplied by suite `iterations`.

### Live adjustment during run
- When an `if` or `switch` branch is selected, unselected branch budget is removed from remaining total.
- When `for` / `while` loop execution finishes, unused loop budget is removed from remaining total.
- Progress `current` (executed requests) is exact; `total` converges toward actual as flow executes.

This keeps estimation simple and predictable up front while improving accuracy in long or branch-heavy flows.

## Results and statistics
- pass/fail summary
- individual request results with status and duration
- latency stats (P50/P90/P95/P99)
- error breakdown

### Grouping
Results are grouped by iteration, then by collection and folder path.

The **Statistics** response-time table shows full `Collection > Folder > Request` labels and a **Calls** count.

### Export options (Results tab)

| Button | Output |
|---|---|
| **Export HTML** | Opens the pre-generated HTML report in your browser. If the file is missing it is regenerated automatically from stored run data. |
| **Export JUnit XML** | Generates a JUnit-compatible XML file (`<testsuites>`, `<properties>`, `<failure>`, `<skipped>`, `<system-out>`) compatible with GitHub Actions, GitLab CI, Jenkins, and other CI tools. |
| **Fix Errors** | Opens GitHub Copilot Chat with a structured failure-analysis prompt for the current run. The prompt is shown for review before the chat opens. If `run-summary.md` exists for the run, HTTP Forge attaches that file directly; otherwise it falls back to an inline summary of failed requests. |

### AI-assisted failure analysis

- **Fix Errors** is available when the current run contains failed requests.
- The generated prompt can be edited before opening Copilot Chat, and `run-summary.md` is attached directly when available.
- HTTP Forge checks whether GitHub Copilot Chat is installed before opening the analysis flow.
- The generated prompt asks Copilot to analyse failures from a business perspective, use MCP-backed Confluence/Jira context if available, and avoid suggesting weaker assertions.

### Deterministic run diagnosis and cascade groups

For completed runs with failures, the suite results panel can request **Diagnose failed run**. Diagnosis runs without an AI provider and shows bounded failure clusters with category, confidence, reason code, evidence IDs and links back to each request result. Overlapping warning/truncation notes point to the next page of failures.

When a suite has request ordering and script variable dependencies (for example login writes `token`, later requests reference `{{token}}`), the diagnosis also shows **Likely cascades**. Each expandable group names the failed upstream root cause and its downstream member failures with dependency evidence (variable and producer/consumer order). Groups never replace the flat per-failure classification — expand or inspect the original failures at any time. Ambiguous producers are left ungrouped rather than guessed.

### Export options (Statistics tab)

Clicking **Export Report** generates a self-contained HTML statistics report with:
- Summary cards (total requests, passed, failed, pass rate, avg/total duration)
- Per-request response-time table (min / avg / P95 / P99 / max / pass rate)
- Error summary table

### HTML report filename

Report files are named `report-<env>-<yyyy-MM-dd>-HH-mm.html` so they are self-describing:

```
results/
  my-suite/
    run-20260722-143500-001/
      report-production-2026-07-22-14-35.html
      junit.xml
      manifest.json
      ...
```

## CLI runs and on-disk results
Runs started from `@http-forge/cli` (or any direct execution host) persist results to:

`.http-forge/.cache/results/<suiteId>/<runId>/`

CLI runs appear in the suite **History** tab when you open the panel.

## Virtual scrolling
Results use virtual scrolling for large runs.

## Execution flow control APIs

Control request execution using Postman-compatible APIs.

### Jump to a request
```javascript
pm.setNextRequest('Get User Details');
```

### Stop execution
```javascript
pm.setNextRequest(null);
```

### Skip HTTP call
```javascript
pm.execution.skipRequest();
```

These APIs affect suite runs only. A jump targets the first `request` node
with that name in the nearest enclosing list (a block, branch, or the top
level) and searches outward if it is not found there. `pm.setNextRequest(null)`
stops the run; if the named request cannot be found, the run stops and a
warning is written to the Test Suite output channel.

## Data-driven testing

Attach a CSV or JSON data file in the Test Suite panel. Each iteration receives the next row, and `{{variable}}` placeholders resolve from that row. Read the raw row through the read-only `pm.iterationData` scope:

```javascript
pm.test('User name matches', () => {
    const expected = pm.iterationData.get('expectedName');
    pm.expect(pm.response.json().name).to.equal(expected);
});
```

## Postman Flow migration mapping

Use this table to translate common Postman Flow patterns into HTTP Forge suite nodes.

| Postman Flow pattern | HTTP Forge equivalent |
|---|---|
| Request block | `request` node |
| If/Else branching | `if` node with `then` + optional `elseif` + optional `else` |
| Switch/router branching | `switch` node with `cases` + optional `default` |
| Repeat/loop behavior | `for` or `while` node |
| Grouped sub-flow | `block` node |
| Inline transform/logic block | `script` node |
| Stop sequence early | `pm.setNextRequest(null)` in script |
| Jump to a named step | `pm.setNextRequest('Request Name')` in script |
| Skip current HTTP call | `pm.execution.skipRequest()` in pre-request script |
| Data-file driven assertions | `pm.iterationData.get('key')` |

### Example: If/Else branch

Postman-style intent: run login, branch on response status, run recovery step on failure.

HTTP Forge pattern:
1. `request` node: Login
2. In the login request's post-response script: `pm.variables.set('loginStatus', String(pm.response.status));`
3. `if` node condition: `pm.variables.get('loginStatus') === '200'`
4. `then` branch: next happy-path request nodes
5. `else` branch: fallback request or script node

### Example: Switch branch by role

Use a `script` node first to set context:

```javascript
pm.variables.set('role', pm.environment.get('userRole') || 'guest');
```

Then use a `switch` node expression:

```javascript
pm.variables.get('role')
```

Create cases like:
- `admin` -> admin-only requests
- `editor` -> editor path
- `viewer` -> read-only path
- `default` -> guest path

### Example: Poll-until-ready loop

Use a `while` node condition such as:

```javascript
pm.variables.get('status') !== 'READY'
```

Inside loop body:
1. `request` node: poll endpoint
2. `script` node: parse response and set `status`

```javascript
const body = pm.response.json();
pm.variables.set('status', body.status);
```

Set `maxIterations` on the `while` node to prevent runaway loops.

### Example: Preserve Postman script behavior

HTTP Forge suite runs are Postman-compatible for common control APIs:
- `pm.setNextRequest(name)`
- `pm.setNextRequest(null)`
- `pm.execution.skipRequest()`
- `pm.iterationData.get(key)`

This means most script-driven Flow logic can be migrated with minimal script rewrites.

### Variable alias support in flow contexts

HTTP Forge supports three equivalent aliases in both **script nodes** and **condition expressions** (`if`, `while`, `switch`, `for`):

| Alias | Description |
|---|---|
| `pm` | Postman-compatible namespace |
| `ctx` | HTTP Forge idiomatic alias |
| `hf` | HTTP Forge shorthand |

All three point to the same API (`variables`, `environment`, `globals`, `iterationData`):

```javascript
// These are all equivalent in conditions and script nodes
pm.variables.get('token')
ctx.variables.get('token')
hf.variables.get('token')

// The current data-file row is available under the same aliases
pm.iterationData.get('role')
ctx.iterationData.get('role')
hf.iterationData.get('role')
```

## Tips
- Keep suite names stable for reporting.
- Use environments to run the same suite across targets.
- Add assertions for expected error-path tests (401/403/404).

## WebSocket and Socket.IO in suites

Test suites can mix HTTP, WebSocket, and Socket.IO request nodes. Each request node references a collection request; the suite executor hydrates the full request (including `requestType` and `websocket` config) before executing. WebSocket requests open and close their own socket per node, and the suite continues with subsequent nodes.

- WebSocket nodes report `ok: true` for a successful `101` handshake.
- Scripts and `pm.test` assertions run against the frame transcript.
- Socket.IO nodes are supported in the interactive Request Tester and in headless suite runs.
- See [WebSocket examples](../reference/websocket-examples.md) for sample requests.

## Hierarchical folders for test suites

Test suites can be organized into nested folders for better management.

### Folder structure
Folders are derived from the directory structure under `storage.root/suites/`. Each subdirectory becomes a folder in the Test Suites tree view.

Each suite is a directory containing `suite.json`, plus optional `scripts/` and
`blocks/` directories for external content:

```
suites/
├── sanity-all/
│   └── suite.json                           (root level)
├── initialization/
│   └── sanity-initialization-and-auth/
│       ├── suite.json
│       └── scripts/setup.js
├── content/
│   └── sanity-content-and-entitlements/
│       └── suite.json
└── tray/
    └── sanity-tray-and-search/
        ├── suite.json
        └── blocks/auth-flow.block.json
```

Legacy flat `{suite-id}.suite.json` files still load and are converted to the
directory format the next time the suite is saved.

### Create a folder
1. Click the **New Folder** button in the Test Suites view title bar, or right-click any item and select **New Folder**.
2. Enter the folder name.
3. The folder is created on disk and appears in the tree view.

### Rename a folder
1. Right-click a folder and select **Rename Folder**.
2. Enter the new name.
3. All suites inside the folder are updated automatically.

### Delete a folder
1. Right-click a folder and select **Delete Folder**.
2. Choose:
   - **Move suites to parent**: suites are moved to the parent folder.
   - **Delete suites too**: all suites in the folder are permanently deleted.

### Move suites and folders (drag-and-drop)
- Drag a test suite onto a folder to move it there.
- Drag a folder onto another folder to move the entire folder (with all contents).
- Drag to the root area to move to the top level.
- Dragging a folder into itself or its own subfolder is prevented.

### Multi-select and run
- **Ctrl+click** (or **Shift+click**) to select multiple suites.
- Right-click any selected suite and choose **Run Selected Test Suites**.
- Or use the command palette: **HTTP Forge: Run Test Suites** (QuickPick multi-select).

All selected suites are combined into a single composite suite with one block node per suite, producing a single combined report.

### Run all suites in a folder
Right-click a folder and select **Run All Suites in Folder**. All suites under that folder (including nested subfolders) are combined into a composite suite.

### External file system changes
The Test Suites tree view watches the file system recursively. Changes made via terminal, VS Code Explorer, or external editors are reflected automatically:
- New `{suite-id}/suite.json` directories (and legacy `*.suite.json` files) appear as suites
- Changes under a suite's `scripts/` or `blocks/` directories are picked up
- Deleted files are removed from the tree
- Renamed files update the suite name
- Moved files update the folder hierarchy
- Modified file contents update the suite metadata

## External scripts for test suites

Suite-level scripts (setup, teardown, validation) can be stored as external `.js` files instead of inline JSON strings, making them readable and editable with full syntax highlighting.

### How it works
- Add a script node, set **Storage** to **External**, and enter a **Script Ref**
  such as `setup`, `setup.js`, or `scripts/setup.js` — all resolve to
  `assets/suites/{suite-id}/scripts/setup.js`
- **New** creates the empty `.js` file; **Open** opens it in VS Code's editor
- On load, the script is read from disk lazily (only when executed or edited)
- Inline script nodes use Monaco with `pm`/`hf` API completions and
  `{{variable}}` suggestions from the selected environment and globals
- Switching back to **Inline** moves the file content into `suite.json` and
  deletes the external file on save
- Existing external `.js` files are treated as the source of truth and are never
  overwritten by a stale inline-library copy

### Benefits
- Full syntax highlighting and linting in VS Code
- Surgical Git diffs (only changed scripts show up)
- No escaping issues (no `\n` or quotes in JSON)
- Edit scripts directly in VS Code's editor

### Backward compatibility
- Inline scripts (`"script": "pm.test(...)"`) still work
- `scriptRef` can reference either an inline key or a file path
- Mixed formats coexist in the same suite

## External blocks for test suites

Large block nodes can be stored as separate `.block.json` files for better organization.

### How it works
- Open a block node, set **Storage** to **External**, and enter a **Block Ref**
  such as `auth-flow` — it resolves to
  `assets/suites/{suite-id}/blocks/auth-flow.block.json`
- **New** creates the empty block file; **Open** opens it in a new Test Suite
  panel for independent editing, and saving that panel writes back to the same
  `.block.json`
- External blocks start collapsed; their child nodes load when you expand them
  (or when the suite runs). The suite tree remains metadata-only at startup.
- Saving the suite or the block panel also persists external scripts nested
  inside the block and clears their inline content from the block JSON
- After a block panel saves, the parent Test Suite or block panel refreshes the
  affected block node in place (unrelated unsaved edits are preserved)
- Switching back to **Inline** moves the child nodes into `suite.json` and
  deletes the external file on save

### Benefits
- Smaller suite JSON files
- Independent version control for large blocks
- Lazy loading — blocks are only loaded when expanded
- Mix inline and external blocks in the same suite

## Test coverage report

Command Palette → `HTTP Forge: Show Test Coverage Report` — opens a visual dashboard showing:
- Total endpoints, tested count, untested count, coverage percentage
- Coverage heatmap (green = tested, red = untested)
- Coverage trend over time from stored run manifests
- Per-endpoint details table
- **Export HTML** button (writes the same self-contained dashboard to a file)

Coverage is computed by the shared core module and matches CLI/MCP endpoint matching.

## Agent skills

Reusable AI workflow templates stored in `.http-forge/skills/`. Default skills include:
- **generate-tests**: Generate test assertions from response
- **create-collection**: Create well-structured collection
- **diagnose-failure**: Diagnose and fix failing tests
- **ci-setup**: CI/CD pipeline setup
- **create-test-suite**: Sanity/regression/smoke/E2E test suites
- **maintain-test-suite**: Drift-check and regenerate suites safely
- **safe-suite-regeneration**: Regenerate stale suites while preserving hand-edited assertions
- **bump-collection-version**: Update collection versions and suite pins

Command Palette → `HTTP Forge: Skills (AI Agent)` lists/opens skills or scaffolds a new one. AI agents can also list and load skills via MCP (`list_skills`, `get_skill`) or CLI (`http-forge skills list/run`). Skills are injected into AI prompts alongside workspace knowledge (README files excluded).
