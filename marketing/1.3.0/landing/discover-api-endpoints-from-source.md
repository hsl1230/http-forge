---
title: "Discover API endpoints from source code with zero OpenAPI specs"
description: "Scan Express, NestJS, Fastify, AWS Lambda, Spring, and FastAPI projects for endpoints, then turn them into requests and suites with HTTP Forge."
slug: discover-api-endpoints-from-source
primaryKeyword: "discover API endpoints from source code"
utmCampaign: "site-1.3.0"
---

# Turn a backend you already have into a working API test suite

OpenAPI specs drift. Many services never had one. HTTP Forge scans the backend source you already maintain, returns endpoints with provenance and confidence, and can turn them into requests and suites. You do not need an OpenAPI document to begin.

## What gets discovered

Six framework providers are included:

- Express, NestJS, Fastify, and AWS Lambda for TypeScript/JavaScript
- Spring for Java
- FastAPI for Python

Each endpoint carries its HTTP method, path, source file, framework, confidence, and provenance so you can judge whether an inferred route is trustworthy. Results are deterministic and sorted, which makes them usable in tests and CI.

Discovery is available from the editor, CLI, and MCP server:

```bash
http-forge discover --path ./backend
http-forge generate-suite --path ./backend --collection "My API"
```

In VS Code, run **HTTP Forge: Discover APIs** to open the Discovered APIs view, then right-click an endpoint to create a request or generate a suite. In an agent workflow, the `create_request_from_endpoint` and `generate_test_suite` MCP tools use the same discovery service.

## From endpoint list to runnable tests

The workflow is deliberately inspectable:

1. **Scan** the source and review endpoints, including low-confidence matches.
2. **Generate** requests with inferred parameters, headers, and example bodies, plus status assertions in each request's post-response script.
3. **Run** the suite against your environment. Path parameters are substituted from variables.
4. **Check drift** when the source changes. Discovery records freshness, and MCP tools can propose suite updates instead of overwriting your edits.

Generated suites are normal `.suite.json` files. Hand-written tests, assertions, and workflow chains can sit beside generated ones.

## Accuracy over guessing

Discovery is built to avoid false positives that break a run. Unknown patterns are reported with low confidence, and coverage gaps are treated as gaps rather than silently filled with guesses. The [discovery article](/articles/discovering-api-endpoints-from-source.html) explains the design and the golden fixtures that lock each framework's output in place.

## Try it on the bundled example

```bash
http-forge init --template examples
http-forge discover --path ./src
```

The [Getting Started guide](/docs/getting-started.html) covers installation, and the [MCP tool workflows](/docs/mcp-tool-workflows.html) show how discovery connects to generation, execution, and drift checks. If you have an existing contract, [OpenAPI import](/docs/import-export.html) is still supported alongside source discovery.

[Read the discovery article](/articles/discovering-api-endpoints-from-source.html) · [Getting Started](/docs/getting-started.html) · [MCP server](/docs/mcp-server.html)
