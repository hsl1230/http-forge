# MCP Tool Workflows

This guide shows common HTTP Forge workflows as **sequences of MCP tools** from a user or AI-agent point of view. Tool names are the canonical MCP names; if your server uses a `toolPrefix`, prepend that prefix to each name.

For tool schemas, see the MCP server documentation and the tool list returned by `tools/list`.

---

## 1. Discover what exists

**Use when:** you are starting with a workspace and need to find collections, folders, requests, or suites.

**Tools:**
1. `list_collections`
2. `list_folders({ collection })`
3. `list_requests({ collection, folder?, offset?, limit? })`
4. `search_requests({ collection, query })`
5. `get_request({ collection, request })`

**What to expect:** collection/folder/request metadata, request details, scripts, and descriptions. Use `detail: "summary"` on `get_request` for a compact view.

---

## 2. Run one request

**Use when:** you want to execute a single saved request and inspect the result.

**Tools:**
1. `list_requests` or `search_requests`
2. `get_request`
3. `run_request({ collection, request, environment?, variables?, headers?, query?, body?, waitMs?, include? })`

**What to expect:** status, response body, assertions, and optional headers/cookies/tests/console output. Use `waitMs` for short synchronous runs; otherwise poll with `get_run_status`.

---

## 3. Run a folder, collection, or suite

**Use when:** you want to execute many requests or a saved test suite.

**Tools:**
- Folder: `run_folder({ collection, folder, environment?, iterations?, concurrency?, stopOnError?, delay?, recursive?, include?, async?, waitMs? })`
- Collection: `run_collection({ collection, environment?, iterations?, concurrency?, stopOnError?, delay?, include?, async?, waitMs? })`
- Suite: `run_suite({ suite, environment?, iterations?, concurrency?, stopOnError?, delay?, variables?, async?, waitMs?, requestFilter?, include? })`

**What to expect:** run summary, failed requests, and a `runId` for async or timed-out runs.

---

## 4. Poll and inspect an async run

**Use when:** a run did not finish within `waitMs`.

**Tools:**
1. `get_run_status({ runId })`
2. `get_run_summary({ runId })`
3. `get_failed_requests({ runId, offset?, limit? })`
4. `get_request_result({ runId, request, iteration? })`
5. `cancel_run({ runId })` if needed

**What to expect:** run state, pass/fail counts, failure details, and per-request results.

---

## 5. Diagnose a failed run

**Use when:** a run failed and you need deterministic root-cause analysis.

**Tools:**
1. `diagnose_run({ runId, offset?, limit?, baselineRunId?, includeNarrative? })`
2. `explain_failure({ runId, request, iteration? })` for one request
3. `get_run_baseline({ suite, runId?, baselineRunId? })`
4. `compare_runs({ suite, currentRunId, baselineRunId?, offset?, limit? })`
5. `list_run_history({ suite, limit?, offset? })`

**What to expect:** failure clusters, confidence, evidence IDs, baseline comparison, and flaky-request evidence. Two runs can show outcome changes, but flakiness requires comparable run history.

---

## 6. Compare runs and inspect baselines

**Use when:** you need to know whether a run is a regression or a new failure.

**Tools:**
1. `get_run_baseline({ suite, runId?, baselineRunId? })`
2. `compare_runs({ suite, currentRunId, baselineRunId?, offset?, limit? })`
3. `list_run_history({ suite, limit?, offset? })`

**What to expect:** compatible-baseline resolution, pass/fail/status/assertion/shape/latency differences, and flaky evidence. Baselines must share environment, target, and runner configuration.

---

## 7. Review assertion quality

**Use when:** a request has weak or missing assertions.

**Tools:**
1. `suggest_assertions({ collection, request, environment?, maxSuggestions? })`
2. `heal_assertions({ collection, request, runId?, draft? })`

**What to expect:** assertion suggestions with quality metadata, and optionally an approval-bound repair proposal. Warnings are review guidance, not hard blocks.

---

## 8. Preview and apply an assertion repair

**Use when:** an API change caused test failures and you want a reviewed repair.

**Tools:**
1. `heal_assertions({ collection, request, draft: true })`
2. Review the returned `proposalId`, `proposalHash`, diff, and validation
3. `apply_assertion_repair({ collection, request, proposalId, proposalHash, approved: true, environment? })`

**Safety:** apply requires the exact proposal ID and hash. It is audited and may verify safe methods (`GET`, `HEAD`, `OPTIONS`) when an environment is supplied.

---

## 9. Preview and apply request edits

**Use when:** you want to change request fields without losing reviewability.

**Tools:**
1. `update_request({ collection, request, ..., dryRun: true })`
2. Review `diff` and `previewHash`
3. `update_request({ collection, request, ..., previewHash })`

**What to expect:** a preview, then an apply gated by the exact `previewHash`. Stale previews return `NEEDS_APPROVAL`.

---

## 10. Delete a request safely

**Use when:** a request should be removed.

**Tools:**
1. `delete_request({ collection, request, dryRun: true })`
2. Review the delete preview
3. `delete_request({ collection, request, confirm: true, previewHash })`

**Safety:** deletion requires explicit confirmation and the returned `previewHash`.

---

## 11. Manage proposals

**Use when:** you need to inspect or reject AI-generated proposals.

**Tools:**
- Create: `heal_assertions({ ..., draft: true })`
- Create: `suggest_structural_improvements({ collection })`
- List: `list_proposals({ kind?, state? })`
- Read: `get_proposal({ proposalId })`
- Reject: `reject_proposal({ proposalId, reason? })`
- Apply structural: `apply_structural_improvements({ collection, improvements, proposalId?, proposalHash? })`
- Apply assertion repair: `apply_assertion_repair({ ... })`

**What to expect:** proposal state, preview, diff, provenance, and explicit rejection/apply transitions.

---

## 12. Manage environments and variables

**Use when:** you need to inspect or update environment values.

**Tools:**
- `list_environments`
- `get_environment_variables({ environment? })`
- `select_environment({ environment })`
- `create_environment({ name, variables? })`
- `delete_environment({ environment, confirm })`
- `set_environment_variable({ environment?, key, value, scope })`
- `unset_environment_variable({ environment?, key })`
- `set_global_variable({ key, value, scope })`
- `get_globals`

**Safety:** use `scope: "permanent"` only when the value should be written to the workspace files.

---

## 13. Scaffold from OpenAPI

**Use when:** you have an OpenAPI spec and want a collection.

**Tools:**
1. `scaffold_collection_from_openapi({ specPath, collectionName?, environmentName? })`
2. `validate_against_spec({ collection, specPath })`
3. `analyze_coverage({ collection, specPath?, folder? })`

---

## 14. Discover and generate from source code

**Use when:** you have backend source code but no OpenAPI spec.

**Tools:**
- `create_request_from_endpoint({ collection, method?, path?, endpointId?, projectPath?, name?, baseUrl?, sampleData? })`
- `generate_test_suite({ collection, projectPath?, name?, baseUrl?, assertBodySchema?, dryRun? })`
- `suggest_workflow({ projectPath? })`
- `generate_workflow({ collection, projectPath?, name?, baseUrl?, dryRun? })`
- `check_drift({ projectPath? })`
- `propose_update({ staleEndpointIds, suites, baseContent, regeneratedContent, apply? })`
- `qa_api({ collection, projectPath?, baseUrl?, environment?, variables?, framework?, dryRun?, aiAssertions?, failOnDrift?, storedGitHash?, storedScannedAt? })`

---

## 15. Validate responses and contracts

**Use when:** you need deterministic contract checks.

**Tools:**
- `validate_response_contract({ specPath, method, path, responseBody, statusCode? })`
- `validate_against_spec({ collection, specPath })`
- `analyze_coverage({ collection, specPath?, folder? })`

---

## 16. AI-assisted collection enhancement

**Use when:** you want help improving bodies, scripts, environment variables, or coverage.

**Tools:**
- `ai_suggest_env_vars({ collection, environment?, minOccurrences? })`
- `apply_env_vars({ collection, suggestions, environment? })`
- `get_requests_for_enhancement({ collection, offset?, limit?, folder? })`
- `apply_request_enhancements({ collection, enhancements })`
- `ai_enhance_collection({ collection, offset?, limit?, folder? })`
- `ai_analyze_coverage({ collection, specPath? })`
- `generate_scenarios({ collection, request?, folder?, offset?, limit? })`
- `generate_request_from_intent({ collection, intent, folder? })`
- `design_api_from_intent({ intent, collectionName?, baseUrl?, environmentName?, apply?, flowOut?, docsOut?, openapiOut? })`

**Safety:** agentic tools return structured tasks. Changes to existing requests or environments go through a preview: call the apply tool with `dryRun: true`, show the diff, then repeat with the returned `previewHash`. New content (generated scenarios, new requests) is added directly.

---

## 17. Configure tool access

**Use when:** you need to control which tools an agent can see or call.

- `toolMode`: `full`, `flat`, `drilldown`, `auto`, or `execution-only`
- `toolProfile`: `execution` (default), `read-only`, `diagnose`, `maintain`, `author`, or `full`. Authoring tools (create/update/delete, proposal apply) need `author` or `full`.
- `toolPrefix`: optional namespace prefix for tool names

`read-only` filters the tool list and blocks disallowed direct calls. It does not make the server read-only by name alone; the profile controls access.

---

## 18. Documentation and discovery

**Use when:** you need reference material.

**Tools:**
- `list_documentation`
- `get_documentation({ topic })`

---

## Safety notes

- Writes that replace or delete existing content require a preview: call with `dryRun: true`, then repeat with the returned `previewHash`. The hash covers the target's current state, so a preview goes stale if the target changes. Without it the call fails with `NEEDS_APPROVAL`.
- Mutations are audited in `.http-forge/audit/mutations.jsonl`.
- Redaction happens at the MCP/AI boundary; execution still receives real values.
- The default `toolProfile: "execution"` hides authoring tools; `read-only` hides every writer. Calls to hidden tools fail with `FORBIDDEN`.
- Maintenance and drift workflows are report-only unless explicitly applied.
- Do not commit generated cache, reports, or temporary demo files unless they are intentional workspace artifacts.
