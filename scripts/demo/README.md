# Reproducible demo capture

Records the real HTTP Forge workbench and the real CLI output from the
deterministic `demo/` workspace. It needs only Node, Playwright (Chromium), and
ffmpeg; no VHS, asciinema, personal tokens, or external API.

## Prerequisites

```bash
nvm use 24               # Node 24.x
ffmpeg -version          # must be on PATH
# Playwright: install in this package or use the sibling package's copy
npm i --no-save playwright
npx playwright install chromium
```

`scripts/demo/lib.mjs` looks for Playwright in this order: `HTTP_FORGE_PLAYWRIGHT`
(module path), local `playwright`, then `../http-forge.playwright/node_modules/playwright`.
The CLI is resolved from `node_modules/@http-forge/cli/dist/cli.js` or the sibling
`../http-forge.cli/dist/cli.js`; override with `HTTP_FORGE_CLI`.

## Run

```bash
npm run demo:capture
# or
node scripts/demo/capture.mjs --scenario workbench
node scripts/demo/capture.mjs --scenario terminal
```

Outputs go to `scripts/demo/out/` (gitignored):

- `workbench/01-workbench.png` … `05-suite-run.png`
- `workbench/workbench.{webm,mp4,gif}`
- `terminal/transcript.txt` (captured CLI output, `[ModuleLoader]` lines filtered)
- `terminal/terminal.{png,webm,mp4,gif}`
- `manifest.json`

Without ffmpeg or with `--no-video`, use the screenshots and transcript only.

## What it does

1. Starts `demo/mock-server.mjs` on `127.0.0.1:4317`.
2. Starts `http-forge view --workspace demo --env demo --port 0 --json`.
3. Workbench scene: expands `Orders API`, opens **List orders**, sends it,
   verifies the 200 response and passing assertions, then opens **Orders API
   flow** and clicks **Run suite**.
4. Terminal scene: runs `run suite "Orders API flow" --workspace demo --env demo
   --agent`, captures its real envelope, and renders it in a terminal-style page
   for the video.
5. Converts the Playwright WebM with ffmpeg to MP4 and GIF.

Recordings are not committed; attach the generated clip to a release note or
social post when needed.
