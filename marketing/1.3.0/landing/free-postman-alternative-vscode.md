---
title: "Free Postman alternative for VS Code, CLI, and AI agents"
description: "Import Postman collections, keep API requests as Git files, run them in VS Code or CI, and let AI agents drive the test lifecycle. MIT licensed and local-first."
slug: free-postman-alternative-vscode
primaryKeyword: "Postman alternative"
utmCampaign: "site-1.3.0"
---

# A free, local-first alternative that fits inside your repo

If your API tests live in a desktop app's cloud workspace, they are hard to review in a pull request, hard to keep in sync with the backend, and hard for CI or an AI agent to reuse. HTTP Forge takes the opposite approach: requests, environments, scripts, and suites are plain files in a Git repository. Open them in VS Code, run them from a terminal, or expose the same workspace to an AI agent through MCP.

It is free, MIT licensed, and does not require a cloud account.

## Import what you already have

HTTP Forge imports Postman Collection v2.x files and environments, OpenAPI 3.0 specs, HAR captures, and curl commands. The import is a one-time migration into editable workspace files; you do not need to rebuild your collections by hand.

```bash
npm install -g @http-forge/cli
http-forge import collection --postman ./MyApi.postman_collection.json --name "My API"
http-forge import env --postman ./MyEnv.postman_environment.json --env staging
```

The collection is written to `.http-forge/collections/` with a `request.json` per request, plus scripts, assertions, and environment files. Export back to Postman or OpenAPI is still available when a teammate needs it.

**Step-by-step migration:** [Import/Export guide](/docs/import-export.html) · [Run Postman collections in CI](/articles/run-postman-collections-in-ci-without-postman.html)

## What makes it different

- **Git-native workspace.** Review request and test changes like code. There is no proprietary database to lock you in.
- **One engine, three surfaces.** The VS Code extension, headless CLI, and MCP server share the same core, so a test added in the editor runs in CI and is visible to an agent.
- **A closed loop.** HTTP Forge does not stop at "response received": diagnose failures, propose assertion fixes, regenerate stale suites, and re-run. Generated tests and proposed fixes remain editable and reviewable.
- **Local-first.** Requests run from your machine. AI features are optional and can use GitHub Copilot or your own provider key.
- **No cost to try.** The extension and core are open source; CI runs headlessly with the CLI.

## How it compares

The [feature comparison](/docs/comparison-postman.html) and [Postman compatibility matrix](/docs/postman-compatibility-matrix.html) document what is supported, what is intentionally different, and current gaps. Compatibility is a work in progress, not a marketing claim — check the matrix for the features you depend on.

## Try it in a minute

```bash
http-forge launch --examples
```

That clones a sample workspace, opens it in VS Code, and lets you send a request immediately. Prefer the terminal? `http-forge view --open`, or try the repository's deterministic [demo workspace](https://github.com/hsl1230/http-forge/tree/main/demo).

[Install from the VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge) · [Getting Started](/docs/getting-started.html)
