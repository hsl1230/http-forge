# API Testing with HTTP Forge vs Generated API Clients + Playwright

## Overview

HTTP Forge can generate typed TypeScript API clients from its collections, and Playwright tests can use those clients to exercise an API. Independently, HTTP Forge also provides its own declarative test suites (`{suite-id}/suite.json` plus `scripts/*.js` and `blocks/*.block.json`), which are executed directly by the HTTP Forge engine.

Both approaches can test the same API, but they produce very different artifacts and fit different workflows. This document compares them from an **AI-agent perspective**: which artifact is easier for an AI to author, run, diagnose, repair, and maintain.

## Table of Contents

1. [HTTP Forge Test Suites (declarative, MCP-native)](#1-http-forge-test-suites-declarative-mcp-native)
2. [Generated API Clients + Playwright (code-first)](#2-generated-api-clients--playwright-code-first)
3. [Comparison](#3-comparison)
4. [Recommendation](#4-recommendation)
5. [Combining Both](#5-combining-both)
6. [Generating API Clients Directly from Code](#6-generating-api-clients-directly-from-code)

---

## 1. HTTP Forge Test Suites (declarative, MCP-native)

HTTP Forge suites are structured data: JSON graphs of nodes (`request`, `script`, `if`, `switch`, `for`, `while`, `block`, `suite`) executed by the shared core engine. Assertions use Postman-style `pm.test()` and Chai `expect()`.

### Strengths for AI

- **Structured, not free-form code.** The agent manipulates a graph of nodes and assertions instead of writing TypeScript test files.
- **MCP-native lifecycle.** The agent can generate, run, diagnose, heal, and regenerate suites through MCP tools (`generate_test_suite`, `run_suite`, `explain_failure`, `heal_assertions`, `check_drift`, `propose_update`) without editing source files.
- **Explicit, diffable state.** Requests, variables, assertions, and scripts are stored as JSON/JS files that are easy to inspect and patch.
- **Self-maintaining.** Generated suites carry `ai_generated` and `derived_from` metadata. Drift detection and 3-way merge can then regenerate stale content while preserving hand edits.
- **CI-friendly runtime.** Suites run headlessly through the CLI/MCP with no browser or compile step, and emit structured JSON, HTML, and JUnit reports the agent can consume.
- **Business context.** Assertions and diagnoses can be grounded in `.http-forge/knowledge/`, per-request `doc.md`, OpenAPI metadata, and run results.

### Tradeoffs

- Less flexible for complex UI flows or advanced test-framework features.
- Assertions are `pm.test()`/Chai-style rather than arbitrary TypeScript.

---

## 2. Generated API Clients + Playwright (code-first)

This approach starts from an HTTP Forge collection, generates a typed API client from it, and then writes Playwright tests that call that client, often alongside browser interactions.

### Strengths for AI

- **Type safety and IDE tooling.** The generated client provides autocomplete and compile-time checks for request and response shapes.
- **Reusable across app and tests.** The same client can be used by application code, scripts, and tests.
- **Rich E2E scenarios.** Playwright can mix API calls with browser automation, visual checks, tracing, and complex async flows.
- **Familiar ecosystem.** It uses standard Playwright reporters, debugging tools, and community tooling.

### Tradeoffs

- The agent must author and maintain TypeScript test code, then run a separate test runner and deal with compile errors.
- Regeneration from discovery is not automatic. The agent has to merge regenerated clients and tests with hand edits.
- Setup and runtime costs are higher: browser, codegen pipeline, and TypeScript compilation.
- Autonomous "diagnose → heal → rerun" loops need custom tooling built around the test runner.

---

## 3. Comparison

| Dimension | HTTP Forge test suites | Generated API client + Playwright |
|---|---|---|
| Primary artifact | Declarative JSON suite graph | TypeScript test code |
| AI authoring model | Tool-driven CRUD over structured data | Free-form code generation and editing |
| Run environment | Headless core/CLI/MCP (no browser) | Playwright test runner (browser optional) |
| Diagnosis & healing | Built-in (`explain_failure`, `heal_assertions`, `propose_update`) | Manual or custom tooling |
| Drift / regeneration | Built-in drift detection and 3-way merge | Manual merge of regenerated code |
| Type safety | Request/response metadata, not compiled TypeScript | Full TypeScript types |
| UI/E2E coverage | No | Yes |
| Setup cost | Low (uses existing workspace) | Medium (codegen + test runner + browser) |
| Best fit | API contract/regression testing, CI gating, autonomous AI maintenance | Browser/E2E flows, type-safe integration, complex scenarios |

---

## 4. Recommendation

- **Use HTTP Forge test suites** for API contract and regression testing, CI gating, and any workflow where the AI should autonomously generate, run, diagnose, and repair tests.
- **Use generated API clients + Playwright** when tests must drive a browser, validate end-to-end user flows, or integrate tightly with a TypeScript codebase.

---

## 5. Combining Both

The two approaches work well together. Use HTTP Forge suites for fast, deterministic API checks, and Playwright (with the generated client) for UI and E2E scenarios. Both can be fed by the same discover → generate → run → report loop, with HTTP Forge suites remaining the more AI-operable artifact for API testing.

---

## 6. Generating API Clients Directly from Code

### Short answer

A natural follow-up question is whether a client can be generated directly from source code, or from a natural-language description of it, without going through collections. The short answer is no: that path skips the structured collection and request layer, and loses the validation that makes the output reliable.

### Why it is risky

| Risk | Explanation |
|---|---|
| No single source of truth | HTTP Forge collections are the canonical, structured representation of endpoints, auth, variables, environments, headers, and bodies. Skipping them means the client is derived from whatever the model inferred, not from a validated contract. |
| Hallucination risk | AI can invent endpoints, parameters, or response shapes that do not exist. Discovery and collection generation force every request to come from real source evidence or an imported OpenAPI spec. |
| Loss of testability and drift detection | Collections feed test suites, coverage analysis, drift checks, and assertion healing. A directly generated client has no built-in way to know when the backend changes. |
| Secrets and environments | Clients often need base URLs, tokens, and per-environment configuration. HTTP Forge's environment and secret-provider layer already handles these safely. |
| No assertion coverage | Generated suites provide runnable contract tests; a bare client gives you types but no verification. |

### When direct generation is acceptable

- **Prototypes or throwaway scripts** where correctness is verified manually.
- **Small, well-documented APIs** where an OpenAPI spec already exists; in that case, generate from the spec rather than raw code.
- **Augmenting** an existing collection or client with a single helper method, reviewed by a human.

### Recommended path

1. **Discover** endpoints from source (`http-forge discover` or MCP `create_request_from_endpoint`) or **import an OpenAPI spec**.
2. **Generate requests** into a collection so they are structured, testable, and environment-aware.
3. **Generate the client** from the collection with `http-forge generate`, so the client is derived from the same contract used for tests.
4. Let AI assist with naming, edge cases, and documentation, but keep discovery, the collection, and OpenAPI as the grounding layer.

In short, direct AI code generation is a shortcut that trades reliability for speed. Use HTTP Forge's discovery/collection/OpenAPI pipeline as the source of truth, then generate clients from it.
