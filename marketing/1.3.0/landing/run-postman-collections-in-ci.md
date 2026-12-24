---
title: "Run Postman collections in CI without Postman"
description: "Import a Postman collection and environment once, then run it headlessly with the HTTP Forge CLI, emit JUnit XML, and fail the build with --exit-code."
slug: run-postman-collections-in-ci
primaryKeyword: "run Postman collection in CI"
utmCampaign: "site-1.3.0"
---

# Run your existing API collection on every pull request

You have a collection that passes locally. CI needs to run it without a desktop app, a paid cloud runner, or a hand-maintained export step. The HTTP Forge CLI imports the collection once, then executes the workspace-native files headlessly and can emit JUnit XML for a pull-request check.

## The four-step setup

**1. Install the CLI.**

```bash
npm install -g @http-forge/cli
```

**2. Import the collection and environment.**

```bash
http-forge import collection --postman ./MyApi.postman_collection.json --name "My API"
http-forge import env --postman ./MyEnv.postman_environment.json --env staging --overwrite
```

**3. Run headlessly and write JUnit.**

```bash
http-forge run collection "My API" \
  --workspace . \
  --environment staging \
  --reporter junit:results/junit.xml \
  --exit-code
```

The command runs the workspace files, not the Postman export. To pick up collection changes, re-import as an explicit CI step or keep authoring in HTTP Forge.

**4. Wire it into GitHub Actions.** Run the command after checkout and publish `results/junit.xml` with your test-report action. Keep the environment file out of Git and import it from repository secrets in CI.

## Why not just use another runner?

If your current headless runner already works, keep it. HTTP Forge's difference is that the same files are executable from the VS Code extension, the CLI, and an MCP server. You can add a test in the editor, run it in CI with the same assertions, and let an AI agent inspect the failure. There is no second copy of the collection to maintain.

Capabilities that matter in CI:

- **Environment handling** — named environments, `--var KEY=VALUE` overrides, and template variables.
- **Reports** — JUnit XML and HTML reports, with structured CLI output for logs.
- **Suites and folders** — run a single request, a folder, a collection, or a multi-step suite.
- **Protocols** — REST, GraphQL, WebSocket, and Socket.IO are available in the same workspace.
- **Local secrets** — the workspace supports secret providers and redacts persisted sensitive values; review the [security guide](/docs/security.html) before committing environment files.

The full walkthrough, including a GitHub Actions workflow and gotchas, is in [How to run Postman collections in CI without Postman](/articles/run-postman-collections-in-ci-without-postman.html). For every run flag, see the [CLI guide](/docs/cli-standalone.html). Try the repository's [deterministic demo workspace](https://github.com/hsl1230/http-forge/tree/main/demo) to see a headless suite run locally with no external API.
