# HTTP Forge demo workspace

A self-contained, deterministic workspace for screenshots, recordings, and
trying the extension/CLI without external APIs, accounts, or secrets.

- One collection (`Orders API`) with three requests:
  `List orders` → `Create order` → `Get order by id`.
- Tests and request chaining (`pm.environment.set('order_id', ...)`) are in
  each request's `scripts/post-response.js`.
- One suite (`Orders API flow`) runs all three in order.
- The demo environment points `base_url` at a local mock server.

## Run it

Terminal 1 — start the local API:

```bash
node demo/mock-server.mjs
```

Terminal 2 — run the suite headlessly:

```bash
npx -y -p @http-forge/cli http-forge run suite "Orders API flow" --workspace demo --env demo --format table
```

Or open the local workbench:

```bash
npx -y -p @http-forge/cli http-forge view --workspace demo --env demo --open
```

The CLI is `@http-forge/cli`. If you already installed it globally (or are in a
linked checkout with `http-forge.cli/dist/cli.js`), use `http-forge ...`
directly.

`mock-server.mjs` is intentionally stateless between restarts and stores new
orders only in memory. Nothing here requires network access beyond
`127.0.0.1:4317`.
