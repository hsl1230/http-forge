# Social drafts — HTTP Forge 1.3.0

Drafts for the 1.3.0 release. Replace nothing unless a custom domain is added;
links below already use the docs-site base URL and 1.3.0 campaign. Disclose
authorship where the community expects it. Do not publish more than one post per
community per day.

Hooks deliberately avoid competitor names. Keep the loop framing:
Design or Discover → Generate → Edit → Run → Report → Fix.

---

## 1. LinkedIn — the safe-agent release

The default MCP profile in HTTP Forge 1.3.0 is now `execution`: an agent can
read, run, and diagnose, but it cannot create, edit, or delete requests, suites,
or environments until you opt in. Replacing or deleting existing content also
requires a preview and the returned `previewHash`.

That matters because "agent" and "unreviewed file writer" should not be the same
thing. In 1.3.0:

- The extension's MCP tools share the same envelope, output budget, and
  redaction boundary as the rest of the agent surface.
- Proposals survive an editor restart.
- The Test Suite diagnosis panel shows cross-request cascades with evidence.

HTTP Forge is local-first, Git-native, and MIT licensed. The full lifecycle —
design or discover, generate, edit, run, report, fix — is still there; the
defaults just respect the review step.

Read the write-safety section: https://hsl1230.github.io/http-forge/docs/mcp-server.html?utm_source=linkedin&utm_medium=social&utm_campaign=1.3.0&utm_content=write-safety#write-safety

Guide: https://hsl1230.github.io/http-forge/guides/mcp-server-for-api-testing.html?utm_source=linkedin&utm_medium=social&utm_campaign=1.3.0&utm_content=mcp-server-for-api-testing

**Image:** attach `assets/linkedin-safe-agent-cover.png` (1200×1200).
Alt text: "HTTP Forge 1.3.0: Agent edits, with a review step. The default MCP profile is execution; replacing writes require dryRun and a previewHash."

---

## 2. Reddit — r/QualityAssurance

**Title:** Running imported API collections on every PR without a desktop client (JUnit + GitHub Actions)

**Body:**

A desktop API client is convenient locally, but CI needs something that can run
headlessly and produce a report. I kept hitting the same setup friction, so I
built HTTP Forge and open-sourced it (MIT).

The workflow I use:

1. Import a collection export and environment once.
2. Run the workspace files headlessly.
3. Emit JUnit XML and use `--exit-code` to fail the build.
4. Keep the same files editable in VS Code and visible to an AI agent through
   the built-in MCP server.

The core command:

```bash
http-forge run collection "My API" \
  --workspace . \
  --environment staging \
  --reporter junit:results/junit.xml \
  --exit-code
```

I am the author, so take this with the usual bias warning. The full steps and a
GitHub Actions example are here:
https://hsl1230.github.io/http-forge/articles/run-postman-collections-in-ci-without-postman.html?utm_source=reddit&utm_medium=social&utm_campaign=1.3.0&utm_content=run-postman-collections-in-ci-without-postman

There is also a small zero-dependency demo workspace with a local mock API if
you want to try the commands without connecting a real backend:
https://github.com/hsl1230/http-forge/tree/main/demo

If you already have a CI runner you like, I would be interested in where this
would need to fit into it.

---

## 3. Reddit — r/mcp

**Title:** MCP server for API testing with execution-only defaults and preview-hash writes

**Body:**

I am the author of HTTP Forge, a local-first API client for VS Code with a
built-in MCP server. The 1.3.0 release is mostly about making agent writes
reviewable by default rather than adding more tools.

How it works now:

- `mcp.toolProfile` defaults to `execution`: read, run, diagnose. Authoring
  (create/edit/delete requests, suites, environments) is opt-in via `author` or
  `full`.
- Replacing or deleting existing content is a two-step call: `dryRun: true`
  returns a diff and `previewHash`, then the apply call must supply that hash.
  If the file changed in between, the write is rejected as stale.
- Results share one redacted envelope with a 64 KiB default budget and
  truncation metadata.
- Assertion-repair proposals persist in `.http-forge/proposals/` across editor
  restarts.

The server runs locally over HTTP JSON-RPC on port 3100 by default. Setup for
Claude Desktop and VS Code/Copilot is in the guide:
https://hsl1230.github.io/http-forge/guides/mcp-server-for-api-testing.html?utm_source=reddit&utm_medium=social&utm_campaign=1.3.0&utm_content=mcp-server-for-api-testing

Feedback on tool boundaries and profile defaults is especially useful — that is
the part I am least sure I got right.

---

## 4. X / Mastodon — short

Agents should be able to run and diagnose API tests without silently rewriting
your files. HTTP Forge 1.3.0 makes `execution` the default MCP profile and
requires a reviewed preview hash for replacing writes. Local-first, MIT.

https://hsl1230.github.io/http-forge/guides/mcp-server-for-api-testing.html?utm_source=x&utm_medium=social&utm_campaign=1.3.0&utm_content=mcp-server-for-api-testing

**Image (optional):** the same 1200×1200 cover as post #1.

---

## 5. Dev.to / Hashnode link note (for existing articles)

When syndicating the two highest-upside articles, use their canonical docs-site
URLs from `utm-canonical-map.md` and add the syndication UTM links there. Do not
publish both on the same day.
