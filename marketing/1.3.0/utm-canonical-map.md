# 1.3.0 canonical URLs and UTM map

Canonical pages do **not** carry UTM parameters. Add UTMs only to links you post
on other sites. Replace the base URL if a custom domain is configured later.

Base: `https://hsl1230.github.io/http-forge`

## Canonical pages

| Page | Canonical URL | Primary keyword | Front-matter campaign |
|---|---|---|---|
| Landing: free alternative | `https://hsl1230.github.io/http-forge/guides/free-postman-alternative-vscode.html` | Postman alternative | `site-1.3.0` |
| Landing: MCP server | `https://hsl1230.github.io/http-forge/guides/mcp-server-for-api-testing.html` | MCP server for API testing | `site-1.3.0` |
| Landing: CI | `https://hsl1230.github.io/http-forge/guides/run-postman-collections-in-ci.html` | run Postman collection in CI | `site-1.3.0` |
| Landing: discovery | `https://hsl1230.github.io/http-forge/guides/discover-api-endpoints-from-source.html` | discover API endpoints from source code | `site-1.3.0` |
| Article: CI without Postman | `https://hsl1230.github.io/http-forge/articles/run-postman-collections-in-ci-without-postman.html` | — | `postman-ci` |
| Article: MCP server | `https://hsl1230.github.io/http-forge/articles/how-i-built-an-mcp-server.html` | — | `mcp-lifecycle` |
| Article: discovery | `https://hsl1230.github.io/http-forge/articles/discovering-api-endpoints-from-source.html` | — | `source-discovery` |
| Article: why HTTP Forge | `https://hsl1230.github.io/http-forge/articles/why-i-built-http-forge.html` | — | `why-http-forge` |
| Article: why CLI | `https://hsl1230.github.io/http-forge/articles/why-i-built-a-cli.html` | — | `why-cli` |
| Article: AI introduction | `https://hsl1230.github.io/http-forge/articles/http-forge-ai-introduction.html` | — | — |
| Article: vs generated clients + Playwright | `https://hsl1230.github.io/http-forge/articles/api-testing-with-http-forge-vs-playwright.html` | — | — |

Article campaign values match `docs/articles/publishing-metadata.md`.

## UTM convention

- `utm_source`: `linkedin`, `reddit`, `devto`, `hashnode`, `medium`, `x`, `newsletter`
- `utm_medium`: `social`, `syndication`, or `email`
- `utm_campaign`: `1.3.0`
- `utm_content`: page slug (for example `mcp-server-for-api-testing`)

Build links with query parameters; never put UTMs in the canonical tag.

## Ready-to-use tracked links

| Placement | URL |
|---|---|
| LinkedIn → MCP landing | `https://hsl1230.github.io/http-forge/guides/mcp-server-for-api-testing.html?utm_source=linkedin&utm_medium=social&utm_campaign=1.3.0&utm_content=mcp-server-for-api-testing` |
| LinkedIn → CI landing | `https://hsl1230.github.io/http-forge/guides/run-postman-collections-in-ci.html?utm_source=linkedin&utm_medium=social&utm_campaign=1.3.0&utm_content=run-postman-collections-in-ci` |
| Reddit → CI landing | `https://hsl1230.github.io/http-forge/guides/run-postman-collections-in-ci.html?utm_source=reddit&utm_medium=social&utm_campaign=1.3.0&utm_content=run-postman-collections-in-ci` |
| Reddit → MCP landing | `https://hsl1230.github.io/http-forge/guides/mcp-server-for-api-testing.html?utm_source=reddit&utm_medium=social&utm_campaign=1.3.0&utm_content=mcp-server-for-api-testing` |
| Reddit → discovery landing | `https://hsl1230.github.io/http-forge/guides/discover-api-endpoints-from-source.html?utm_source=reddit&utm_medium=social&utm_campaign=1.3.0&utm_content=discover-api-endpoints-from-source` |
| dev.to → CI article | `https://hsl1230.github.io/http-forge/articles/run-postman-collections-in-ci-without-postman.html?utm_source=devto&utm_medium=syndication&utm_campaign=1.3.0&utm_content=run-postman-collections-in-ci-without-postman` |
| dev.to → MCP article | `https://hsl1230.github.io/http-forge/articles/how-i-built-an-mcp-server.html?utm_source=devto&utm_medium=syndication&utm_campaign=1.3.0&utm_content=how-i-built-an-mcp-server` |
| GitHub release → docs | `https://hsl1230.github.io/http-forge/?utm_source=github&utm_medium=release-notes&utm_campaign=1.3.0` |
