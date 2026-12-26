# HTTP Forge demo workspace

A self-contained, deterministic workspace for screenshots, recordings, and
trying the extension, CLI, codegen, and Playwright integration without external
APIs, accounts, or secrets.

- One collection (`Orders API`) with three requests:
  `List orders` → `Create order` → `Get order by id`.
- Tests and request chaining (`pm.environment.set('order_id', ...)`) are in
  each request's `scripts/post-response.js`.
- One suite (`Orders API flow`) runs all three in order.
- The demo environment points `base_url` at a local mock server.
- A tiny Playwright test in `demo/playwright/` runs the generated clients
  against the same workspace and environment.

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

## Collection → typed client → Playwright

With the mock API running, generate typed clients from the same collection and
run the Playwright test:

```bash
# Generate typed clients from the demo collection
npx -y -p @http-forge/cli http-forge generate client \
  --input demo/collections --out demo/playwright/api-clients

# One-time install of the demo test dependencies
npm install --prefix demo/playwright

# Run the generated clients against demo/ (workspace fixtures, environment "demo")
npm test --prefix demo/playwright
```

The test imports `demo/playwright/api-clients/orders-api/01-orders` and uses
`@http-forge/playwright/test` to load the demo workspace environment. It
exercises `listOrders`, `createOrder`, and `getOrder`, chaining the new order id
through the environment. Generated files and test artifacts are ignored by Git.

The same workspace backs every surface: edit or run `Orders API` in VS Code,
run the suite with the CLI, and call the generated clients from Playwright.

`mock-server.mjs` is intentionally stateless between restarts and stores new
orders only in memory. Nothing here requires network access beyond
`127.0.0.1:4317`.
