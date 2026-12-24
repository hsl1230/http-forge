# HTTP Forge Configuration

HTTP Forge uses `.http-forge/http-forge.config.json` in the workspace root.

For a complete, copyable example, see
[`resources/http-forge.config.example.json`](../../resources/http-forge.config.example.json).

## File location

```
your-workspace/
|-- .http-forge/
|   `-- http-forge.config.json
|-- http-forge.secrets.json   (legacy/deprecated, ignored)
`-- ...
```

## Path resolution

Relative paths are not all resolved from the same directory. With the normal
layout (`.http-forge/http-forge.config.json`), the config file directory is
`<workspace>/.http-forge`.

| Field | Base for relative paths |
|---|---|
| `storage.root` | Config file directory |
| `storage.history` | Config file directory |
| `storage.results` | Config file directory |
| `scripts.modulePaths[]` | Config file directory |
| `restClientExport.path` | Config file directory |
| `request.tls.caPath`, `certPath`, `keyPath`, `pfxPath` | Workspace root |
| `request.certificates[].caPath`, `certPath`, `keyPath`, `pfxPath` | Workspace root |
| `discovery.customSeedLoaderModulePath` | Discovery project root |

Absolute paths are used unchanged. When no config file exists, relative paths
use the workspace root as their base; storage lookup also probes existing
workspace layouts before falling back.

For a config at `.http-forge/http-forge.config.json`:

```json
{
  "storage": {
    "root": "./assets",
    "history": "./.cache/histories",
    "results": "./.cache/results"
  },
  "scripts": {
    "modulePaths": ["./modules", "../shared-modules"]
  },
  "restClientExport": {
    "path": "./exports"
  },
  "request": {
    "tls": {
      "caPath": "./certs/ca.pem"
    }
  }
}
```

Resolved paths:

| Config value | Resolved location |
|---|---|
| `root: "./assets"` | `<workspace>/.http-forge/assets` |
| `history: "./.cache/histories"` | `<workspace>/.http-forge/.cache/histories` |
| `results: "./.cache/results"` | `<workspace>/.http-forge/.cache/results` |
| `modulePaths: "./modules"` | `<workspace>/.http-forge/modules` |
| `modulePaths: "../shared-modules"` | `<workspace>/shared-modules` |
| `restClientExport.path: "./exports"` | `<workspace>/.http-forge/exports` |
| `request.tls.caPath: "./certs/ca.pem"` | `<workspace>/certs/ca.pem` |

`../` paths escape `.http-forge`; for example, `"root": "../api-tests"` resolves
to `<workspace>/api-tests`.

### Defaults and the `.http-forge` prefix

The built-in defaults are written in workspace-relative form, such as
`./.http-forge/assets`. When the config file is inside `.http-forge`, HTTP Forge
strips the redundant `.http-forge/` prefix before joining, so the default
resolves to `<workspace>/.http-forge/assets`, not
`.http-forge/.http-forge/assets`. The same rule applies to `storage.history`,
`storage.results`, and `scripts.modulePaths`.

The `request.tls` and `request.certificates` paths are different: they are
resolved against the workspace root, not the config directory. A value such as
`./certs/ca.pem` therefore resolves to `<workspace>/certs/ca.pem` whether the
config file is at the workspace root or inside `.http-forge`.

## Migration mapping

| Old location | Current location |
|---|---|
| `http-forge.config.json` | `.http-forge/http-forge.config.json` |
| `http-forge-assets/` | `.http-forge/assets/` |
| `.http-forge-cache/` | `.http-forge/.cache/` |

## Default behavior
If the config file is missing, HTTP Forge uses defaults:
- storage root: `./.http-forge/assets`
- history: `./.http-forge/.cache/histories`
- results: `./.http-forge/.cache/results`

You do not need to copy every default into your project config. A minimal
`http-forge.config.json` is valid; only override the fields you want to change.

## Complete default configuration

```json
{
  "version": "1.0",
  "storage": {
    "format": "folder",
    "root": "./.http-forge/assets",
    "history": "./.http-forge/.cache/histories",
    "results": "./.http-forge/.cache/results"
  },
  "request": {
    "timeout": 30000,
    "followRedirects": true,
    "maxRedirects": 10,
    "strictSSL": true,
    "tls": {},
    "certificates": []
  },
  "scripts": {
    "modulePaths": ["./.http-forge/assets/src", "./.http-forge/assets/lib"],
    "scope": "shared",
    "timeout": 5000
  },
  "runner": {
    "resultsRetentionDays": 7,
    "indexPageSize": 1000,
    "recentErrorsLimit": 20,
    "report": {
      "maxBodyChars": 100000,
      "embedBodies": "failed"
    }
  },
  "environments": {
    "default": "dev"
  },
  "restClientExport": {
    "path": "collections-rest-client",
    "mergeGlobals": true
  },
  "mcp": {
    "port": 3100,
    "excludedCollections": [],
    "excludedSuites": [],
    "toolPrefix": "",
    "maxRequestsPerCall": 500,
    "toolMode": "auto",
    "toolProfile": "execution",
    "mutationPreview": "required",
    "maxOutputBytes": 65536,
    "drilldownThreshold": 100,
    "toolPageSize": 200,
    "cors": {
      "allowedOrigins": ["http://localhost", "http://127.0.0.1"]
    }
  },
  "proxy": null,
  "secrets": {
    "providers": {
      "aws": { "provider": "aws" },
      "azure": { "provider": "azure", "vaultUrl": "" },
      "gcp": { "provider": "gcp" },
      "vault": { "provider": "vault" },
      "op": { "provider": "1password" },
      "doppler": { "provider": "doppler" }
    }
  }
}
```

## Proxy support

HTTP Forge routes all requests through the configured proxy using a native CONNECT tunnel — no extra npm packages required.

### Basic proxy

```json
{
  "proxy": {
    "http": "http://proxy.corp.com:8080",
    "https": "http://proxy.corp.com:8080"
  }
}
```

### Authenticated proxy

Embed credentials directly in the proxy URL:

```json
{
  "proxy": {
    "http": "http://user:pass@proxy.corp.com:8080",
    "https": "http://user:pass@proxy.corp.com:8080"
  }
}
```

### Bypass list

```json
{
  "proxy": {
    "https": "http://proxy.corp.com:8080",
    "bypass": ["localhost", "127.0.0.1", "*.internal.corp.com"]
  }
}
```

Bypass patterns support:
- Exact host: `api.local`
- Wildcard subdomain: `*.corp.example.com`
- Wildcard all: `*`

### Disabling proxy

Set `proxy` to `null` (default) to disable:

```json
{
  "proxy": null
}
```

### How it works

- **HTTPS targets**: HTTP Forge opens a TCP connection to the proxy and sends a `CONNECT` tunnel request, then upgrades to TLS. The proxy only sees the target host/port, not the request content.
- **HTTP targets**: requests are sent to the proxy host with an absolute URI path as required by HTTP/1.1.
- **Proxy auth**: `Proxy-Authorization: Basic ...` is added automatically when credentials appear in the proxy URL.
- **Live reload**: saving `.http-forge/http-forge.config.json` with updated proxy settings takes effect immediately for the next request — no VS Code restart needed.

## TLS and certificate support

HTTP Forge supports TLS settings in both project config and per-request settings.

### Global defaults (`request.tls`)
Use this for shared CA/client-cert defaults:

```json
{
  "request": {
    "tls": {
      "caPath": "./certs/ca.pem",
      "certPath": "./certs/client-cert.pem",
      "keyPath": "./certs/client-key.pem",
      "passphrase": "",
      "servername": "api.example.com"
    }
  }
}
```

### Host-based mappings (`request.certificates`)
Use this for Postman-style host matching:

```json
{
  "request": {
    "certificates": [
      {
        "host": "api.internal.example.com",
        "certPath": "./certs/client-cert.pem",
        "keyPath": "./certs/client-key.pem",
        "enabled": true
      },
      {
        "host": "*.corp.example.com",
        "pfxPath": "./certs/client.p12",
        "passphrase": "",
        "enabled": true
      }
    ]
  }
}
```

Supported TLS fields:
- `caPath`
- `certPath`
- `keyPath`
- `pfxPath`
- `passphrase`
- `servername`

## Configuration reference

| Section | Property | Default | Description |
|---|---|---|---|
| version | - | `"1.0"` | Config schema version |
| storage | `format` | `"folder"` | Storage format |
| storage | `root` | `"./.http-forge/assets"` | Root for collections/environments/flows/suites (relative to config file directory) |
| storage | `history` | `"./.http-forge/.cache/histories"` | History location (relative to config file directory) |
| storage | `results` | `"./.http-forge/.cache/results"` | Suite results location (relative to config file directory) |
| request | `timeout` | `30000` | Request timeout in ms |
| request | `followRedirects` | `true` | Follow redirects |
| request | `maxRedirects` | `10` | Max redirect count |
| request | `strictSSL` | `true` | Verify server TLS certificates |
| request | `tls` | `{}` | Default TLS options (cert paths relative to workspace root) |
| request | `certificates` | `[]` | Host-based cert mappings (cert paths relative to workspace root) |
| scripts | `modulePaths` | `["./.http-forge/assets/src","./.http-forge/assets/lib"]` | Module lookup paths (relative to config file directory) |
| scripts | `scope` | `"shared"` | `shared` or `isolated` script scoping |
| scripts | `timeout` | `5000` | Per-script execution budget (ms) |
| runner | `resultsRetentionDays` | `7` | Result retention in days |
| runner | `indexPageSize` | `1000` | Result index page size |
| runner | `recentErrorsLimit` | `20` | Number of recent errors tracked |
| runner.report | `maxBodyChars` | `100000` | Max characters per request/response body embedded in HTML reports. Larger bodies are truncated; full bodies remain in on-disk result files |
| runner.report | `embedBodies` | `"failed"` | Which request bodies to embed in HTML reports: `"all"`, `"failed"`, or `"none"` |
| environments | `default` | `"dev"` | Default environment name |
| restClientExport | `path` | `"collections-rest-client"` | REST Client export path (relative to config file directory; with the normal layout the default resolves to `.http-forge/collections-rest-client`) |
| restClientExport | `mergeGlobals` | `true` | Merge globals on export |
| mcp | `port` | `3100` | MCP server port |
| mcp | `excludedCollections` | `[]` | Hide collections from MCP |
| mcp | `excludedSuites` | `[]` | Hide suites from MCP |
| mcp | `toolPrefix` | `""` | Prefix for MCP tools |
| mcp | `maxRequestsPerCall` | `500` | Max requests per run call |
| mcp | `toolMode` | `"auto"` | `auto`, `drilldown`, `flat`, or `execution-only`. `execution-only` exposes only runtime tools (~20) — best for AI agents with workspace file access. In `auto` mode, upgrades to `execution-only` automatically when `.http-forge/AGENTS.md` exists. |
| mcp | `toolProfile` | `"execution"` | Tool-list capability filter: `execution` (default: read, run and diagnose tools, no authoring writes), `read-only` (annotation-derived, never exposes writers), `diagnose`, `maintain` (report-only drift/coverage), `author` (adds writes and proposal apply), or `full`. Applies after the tool-mode filter; calls to hidden tools fail with `FORBIDDEN`. |
| mcp | `mutationPreview` | `"required"` | `required`: MCP writes that replace or delete existing content must be called with `dryRun:true` first and repeated with the returned `previewHash`, else they fail with `NEEDS_APPROVAL`. Additive writes into empty targets need no preview. `optional`: `previewHash` is checked only when supplied. |
| mcp | `maxOutputBytes` | `65536` | Byte budget per MCP tool result (4096–1048576). Larger results are truncated with `truncated:true` and a hint to retry with `detail:"summary"`. |
| mcp | `drilldownThreshold` | `100` | Auto-switch threshold |
| mcp | `toolPageSize` | `200` | Max tools per page |
| mcp | `cors.allowedOrigins` | localhost origins | MCP CORS allowlist |
| proxy | `http` | - | HTTP proxy URL (e.g. `http://proxy.corp.com:8080`) |
| proxy | `https` | - | HTTPS proxy URL. Falls back to `proxy.http` if omitted |
| proxy | `bypass` | `[]` | Host patterns to skip proxy (exact or wildcard, e.g. `*.internal.com`) |
| secrets | `providers` | built-in aliases | Secret provider aliases/config (built-in providers, Doppler `serviceToken`, or a `custom` module) |

## Directory structure

```
your-workspace/
|-- .http-forge/
|   |-- http-forge.config.json
|   |-- assets/
|   |   |-- collections/
|   |   |-- environments/
|   |   |-- flows/
|   |   `-- suites/
|   `-- .cache/
|       |-- histories/
|       `-- results/
`-- ...
```

## Secrets
Workspace-level `http-forge.secrets.json` is no longer used.

Use `secrets.providers` inside `.http-forge/http-forge.config.json` instead. Besides the built-in
providers, `"provider": "custom"` loads a resolver module from `scripts.modulePaths`; see
[Custom providers](secret-providers.md#custom-providers).

Secret values support **JSON path resolution** — use dot-notation to extract nested values from
bundled JSON secrets: `{{secret:gcp/my-bundle.db.password}}`. Raw values are cached with a
5-minute TTL and cleared at the start of each run. See [JSON path resolution](secret-providers.md#json-path-resolution-secret-bundling).

Store secrets in environment-local files under your environments folder (for example `dev.local.json` or `_global.local.json`) and keep them gitignored.

## Partial configuration
Missing fields fall back to defaults.

```json
{
  "version": "1.0",
  "storage": {
    "root": "./api-tests/assets"
  },
  "environments": {
    "default": "sit"
  }
}
```

## MCP project settings

The `mcp` section controls what the MCP server exposes to AI agents.

```json
{
  "mcp": {
    "excludedCollections": ["internal-admin"],
    "excludedSuites": ["load-test"],
    "toolMode": "auto",
    "drilldownThreshold": 200
  }
}
```

> Note: MCP port is project config (`mcp.port` in `.http-forge/http-forge.config.json`, default `3100`). Auto-start remains a VS Code setting (`httpForge.mcpServer.autoStart`).
