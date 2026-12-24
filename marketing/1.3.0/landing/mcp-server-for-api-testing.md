---
title: "An MCP server for API testing that closes the loop"
description: "Give AI agents read, run, and diagnose access to your API workspace by default, with opt-in authoring, preview-hash writes, redaction, and bounded output."
slug: mcp-server-for-api-testing
primaryKeyword: "MCP server for API testing"
utmCampaign: "site-1.3.0"
---

# Give your agent an API testing loop, not just a request tool

An agent that can send a request is useful. An agent that can generate a test, run it, read the failure, propose a fix, and verify the fix is a different tool. HTTP Forge ships a native MCP server that shares its engine with the VS Code extension and CLI — so your agent works on the same requests, environments, and test suites you do.

## Start the server

1. Open your workspace in VS Code with HTTP Forge installed.
2. Run **HTTP Forge: Start MCP Server** from the Command Palette (or click the `⊙ MCP ○` status-bar item).
3. Point your MCP client at the local server.

Claude Desktop configuration:

```json
{
  "mcpServers": {
    "http-forge": {
      "url": "http://localhost:3100/mcp"
    }
  }
}
```

VS Code / GitHub Copilot `.vscode/mcp.json`:

```json
{
  "servers": {
    "http-forge": {
      "type": "http",
      "url": "http://localhost:3100"
    }
  }
}
```

## Safe by default

Version 1.3.0 makes the default MCP tool profile `execution`. Agents can read, run, and diagnose, but cannot create, edit, or delete requests, suites, or environments until you explicitly opt in with `"toolProfile": "author"` (or `"full"`) in `.http-forge/http-forge.config.json`. Calls to unavailable tools fail with `FORBIDDEN` and name the setting.

When authoring is enabled, replacing or deleting existing content takes two steps: call with `dryRun: true`, review the diff, then repeat with the returned `previewHash`. A changed target invalidates the hash. Agents cannot silently overwrite a file you edited in between.

Every tool result goes through the same redaction and output-budget boundary. Results larger than the 64 KiB default are truncated with metadata telling the agent to retry in summary mode.

## What the loop looks like

- **Discover** endpoints from source code or OpenAPI, or create a request from a discovered endpoint.
- **Generate** request scripts and test suites from those endpoints.
- **Run** requests, collections, folders, or suites; long runs can be polled by run ID.
- **Diagnose** failures and review cascades across dependent requests.
- **Fix** assertions or stale suites through reviewable proposals. Proposals persist in `.http-forge/proposals/` across editor restarts.

The [MCP server guide](/docs/mcp-server.html) documents the tools, profiles, prompts, resources, and settings. The [tool workflows page](/docs/mcp-tool-workflows.html) shows common combinations, and [Write safety](/docs/mcp-server.html#write-safety) covers previews and proposal review.

## Why local

The MCP server runs beside your workspace. There is no hosted control plane, no account, and no copy of your collection in the cloud. AI providers are optional: use GitHub Copilot or bring your own key.

[Read how the MCP server was built](/articles/how-i-built-an-mcp-server.html) · [Set up the server](/docs/mcp-server.html) · [Install HTTP Forge](https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge)
