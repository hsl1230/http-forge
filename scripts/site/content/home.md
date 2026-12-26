---
title: "HTTP Forge — local-first API testing for VS Code, CLI, and AI agents"
description: "Design or discover APIs, generate tests, edit, run, report, and fix — in VS Code, in CI, or through an AI agent. Postman-compatible, Git-native, offline, and MIT licensed."
---

<div class="hero">
  <div class="hero-inner">
    <div class="hero-copy">
      <p class="eyebrow">VS Code · CLI · Codegen · Playwright · MCP · local files</p>
      <h1>API testing that closes the loop.</h1>
      <p class="lede">Design or discover APIs, generate tests, edit them, run, report, and fix — then run again. Keep requests, environments, and suites in your repository. Drive the same workspace from VS Code, a terminal, or an AI agent.</p>
      <div class="buttons">
        <a class="btn primary" href="/docs/getting-started.html">Get started</a>
        <a class="btn" href="https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge">Install for VS Code</a>
        <a class="btn" href="https://github.com/hsl1230/http-forge/tree/main/demo">Try the demo workspace</a>
      </div>
      <p class="small">No cloud account required. Free and open source under the MIT license.</p>
    </div>
    <div class="hero-media">
      <img src="/resources/screenshots/discovery-and-report.png" alt="HTTP Forge discovered APIs and report views">
    </div>
  </div>
</div>

<div class="section">
  <div class="section-inner">
    <h2>One loop, not a one-way pipeline</h2>
    <p class="lede">Most tools stop when the response arrives. HTTP Forge keeps going: it turns what it learned back into working tests.</p>
    <div class="steps">
      <div class="step"><h3>Design or discover</h3><p>Build requests by hand, import Postman/OpenAPI/HAR, design an API from an intent, or scan Express, Nest, Fastify, Lambda, Spring, and FastAPI source.</p></div>
      <div class="step"><h3>Generate</h3><p>Turn endpoints into requests, suites, flows, and workflow chains. Generated artifacts are normal files you can read and edit.</p></div>
      <div class="step"><h3>Edit</h3><p>Refine bodies, assertions, scripts, environments, and suites in VS Code or the local browser workbench. Nothing is hidden in a proprietary database.</p></div>
      <div class="step"><h3>Run</h3><p>Execute a request, collection, folder, or suite in the editor, in CI with the headless CLI, or through MCP tools.</p></div>
      <div class="step"><h3>Report</h3><p>Get structured results, JUnit/HTML/Markdown reports, coverage, and diagnosed cascades — not just a wall of logs.</p></div>
      <div class="step"><h3>Fix ↺</h3><p>Agents and humans can repair assertions, regenerate stale suites, and re-run. Every proposed change stays reviewable.</p></div>
    </div>
  </div>
</div>

<div class="section section-alt">
  <div class="section-inner">
    <h2>Five surfaces, one workspace</h2>
    <div class="cards">
      <div class="card">
        <h3>VS Code extension</h3>
        <p>Request tester, collections and environments trees, test suites, the Discovered APIs view, AI features, and MCP server — inside your editor.</p>
        <p class="small"><a href="/docs/extension.html">Extension guide →</a></p>
      </div>
      <div class="card">
        <h3>Headless CLI</h3>
        <p>Run collections and suites in pipelines, emit JUnit/HTML, build an inventory, discover endpoints, and serve the local QA workbench with <code>http-forge view</code>.</p>
        <p class="small"><a href="/docs/cli-standalone.html">CLI guide →</a></p>
      </div>
      <div class="card">
        <h3>Codegen</h3>
        <p>Turn the same collections into typed TypeScript clients. Schema-first request and response types, path constraints as unions, and barrel exports — one command.</p>
        <p class="small"><a href="/docs/codegen.html">Codegen guide →</a></p>
      </div>
      <div class="card">
        <h3>Playwright</h3>
        <p>Use generated clients in Playwright tests with workspace-aware <code>forge</code> and <code>forgeRequest</code> fixtures. Load environments, variables, and secrets without extra glue.</p>
        <p class="small"><a href="/docs/playwright.html">Playwright guide →</a></p>
      </div>
      <div class="card">
        <h3>MCP server</h3>
        <p>Let Claude, Copilot, or another agent read, run, diagnose, and propose changes through a bounded, redacted tool surface with execution-first write safety.</p>
        <p class="small"><a href="/docs/mcp-server.html">MCP guide →</a></p>
      </div>
    </div>
  </div>
</div>

<div class="section">
  <div class="section-inner">
    <h2>What's new in 1.3.0</h2>
    <div class="cards">
      <div class="card">
        <h3>Safer agent edits</h3>
        <p>The default MCP tool profile is now <code>execution</code>: agents can read, run, and diagnose, but cannot create, edit, or delete until you opt in with <code>author</code>. Replacement/deletion calls need a preview and the returned <code>previewHash</code>.</p>
      </div>
      <div class="card">
        <h3>Boundary, everywhere</h3>
        <p>The extension's MCP tools share the agent envelope, output budget, and redaction boundary. Flat run tools go through the same boundary, and proposals survive editor restarts.</p>
      </div>
      <div class="card">
        <h3>Easier failure triage</h3>
        <p>The Test Suite diagnosis panel groups cross-request cascades with dependency and evidence details, while keeping the flat cluster view available.</p>
      </div>
    </div>
    <p class="small"><a href="https://github.com/hsl1230/http-forge/blob/main/CHANGELOG.md">Read the full changelog →</a></p>
  </div>
</div>

<div class="section section-alt">
  <div class="section-inner">
    <h2>Start in under a minute</h2>
    <p>Install the CLI globally, open the bundled examples, or point the local workbench at your own workspace.</p>

```bash
npm install -g @http-forge/cli
http-forge launch --examples
```

    <p>Or try the repository's deterministic demo workspace (a local mock API plus one collection and one suite):</p>

```bash
node demo/mock-server.mjs
http-forge run suite "Orders API flow" --workspace demo --env demo --format table
http-forge view --workspace demo --env demo --open
```

    <p>Turn the same collection into typed clients and run them in Playwright:</p>

```bash
http-forge generate client --input ./collections --out ./api-clients
npx playwright test
```

    <p>Prefer to read first? Start with <a href="/articles/why-i-built-http-forge.html">why HTTP Forge exists</a>, <a href="/articles/http-forge-ai-introduction.html">the AI introduction</a>, or the guides <a href="/guides/postman-collection-to-typescript-client.html">from Postman collection to typed TypeScript client</a> and <a href="/guides/playwright-api-testing-http-forge.html">Playwright API testing with HTTP Forge</a>.</p>
  </div>
</div>

<div class="section">
  <div class="section-inner">
    <h2>Git-native by design</h2>
    <p>Requests, environments, scripts, and suites are plain JSON, Markdown, and JavaScript files. That means readable pull requests, mergeable changes, offline use, and no lock-in — and it is why an agent can work on the same workspace you do.</p>
    <ul>
      <li><strong>Postman-compatible script API</strong> (<code>pm</code>, <code>ctx</code>, <code>hf</code>) and collection import.</li>
      <li><strong>REST, GraphQL, WebSocket, and Socket.IO</strong> requests in the same workspace.</li>
      <li><strong>Secret redaction</strong> for persisted files, with configurable secret providers.</li>
      <li><strong>OpenAPI 3.0 design and import</strong>, TypeScript codegen, and Playwright integration.</li>
    </ul>
    <div class="buttons">
      <a class="btn" href="/guides/index.html">Read the guides</a>
      <a class="btn" href="/docs/index.html">Browse the docs</a>
      <a class="btn" href="https://github.com/hsl1230/http-forge">View the source</a>
    </div>
  </div>
</div>

<div class="section section-alt">
  <div class="section-inner">
    <h2>For AI agents and the people who review them</h2>
    <p>HTTP Forge ships a native MCP server and an agent-oriented CLI envelope with bounded output, redaction, and explicit next actions. Agents can run and diagnose by default; authoring tools are opt-in. Preview hashes and proposals keep structural changes reviewable, and the AGENTS.md template in each workspace explains the safe workflow.</p>
    <p class="small"><a href="/docs/mcp-server.html#write-safety">Read the write-safety section →</a> · <a href="/docs/mcp-tool-workflows.html">MCP tool workflows →</a></p>
  </div>
</div>
