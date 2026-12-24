#!/usr/bin/env node
/**
 * Reproducible demo capture for the local Orders API demo workspace.
 *
 * Uses the real CLI workbench (Playwright + Chromium) and real CLI output
 * (rendered into a video-friendly terminal). Unlike VHS/asciinema, it needs
 * only Playwright and ffmpeg. Output files are written below scripts/demo/out
 * (gitignored) so large recordings never enter the repository.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  convertRecording, parseDemoArgs, repoRoot, requireFfmpeg, resolveCli, resolvePlaywright,
  runProcess, sleep, startMock, startViewer, waitForMock,
} from './lib.mjs';

const args = parseDemoArgs(process.argv.slice(2));
if (args.help) {
  console.log(`Usage: node scripts/demo/capture.mjs [--scenario workbench|terminal|all] [--out dir] [--no-video]
Env: HTTP_FORGE_CLI=path/to/cli.js, HTTP_FORGE_PLAYWRIGHT=path/to/playwright, DEMO_API_PORT=4317`);
  process.exit(0);
}
if (!['workbench', 'terminal', 'all'].includes(args.scenario)) {
  console.error(`Unknown scenario "${args.scenario}". Use workbench, terminal, or all.`);
  process.exit(2);
}
if (args.video) requireFfmpeg();

fs.mkdirSync(args.out, { recursive: true });
const manifest = { generatedAt: new Date().toISOString(), scenario: args.scenario, files: {} };
const mock = startMock();
const cleanup = () => mock.stop();
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });

const scenario = async (name, fn) => {
  if (args.scenario !== 'all' && args.scenario !== name) return;
  console.log(`\n▶ ${name}`);
  manifest.files[name] = await fn();
  console.log(`  wrote ${JSON.stringify(manifest.files[name])}`);
};

const finishVideo = async (context, videoBase) => {
  const video = context.pages()[0]?.video() || context.pages()[1]?.video();
  if (!video) return {};
  await context.close();
  const webm = `${videoBase}.webm`;
  await video.saveAs(webm);
  const converted = await convertRecording(webm, videoBase, { gifWidth: 1200 });
  return { video: webm, ...converted };
};

let browser;
try {
  await waitForMock();
  const { chromium } = resolvePlaywright();
  browser = await chromium.launch({ headless: true });

  await scenario('workbench', async () => {
    const viewer = startViewer();
    try {
      const meta = await viewer.meta;
      const dir = path.join(args.out, 'workbench');
      fs.mkdirSync(dir, { recursive: true });
      const context = await browser.newContext({
        viewport: { width: 1600, height: 1000 },
        ...(args.video ? { recordVideo: { dir: path.join(dir, 'raw'), size: { width: 1600, height: 1000 } } } : {}),
      });
      const page = await context.newPage();
      await page.goto(meta.runnerUrl, { waitUntil: 'networkidle' });
      await page.locator('#collection-tree .tree-row').first().waitFor({ timeout: 15000 });
      await page.locator('#environment').selectOption('demo').catch(() => {});
      await sleep(700);
      const shots = [];
      const shot = async (name) => {
        const file = path.join(dir, name);
        await page.screenshot({ path: file });
        shots.push(file);
      };
      await shot('01-workbench.png');
      const folder = page.locator('#collection-tree .tree-row').filter({ hasText: '01 - Orders' }).first();
      if (await folder.count()) {
        const twisty = folder.locator('.tree-twisty');
        if (await twisty.count()) await twisty.click();
        else await folder.click();
      }
      await sleep(700);
      await shot('02-collection.png');
      const requestRow = page.locator('#collection-tree .tree-row').filter({ hasText: 'List orders' }).first();
      await requestRow.waitFor({ timeout: 10000 });
      await requestRow.click();
      await page.locator('#url-editor').waitFor({ timeout: 10000 });
      await sleep(800);
      await shot('03-request.png');
      await page.locator('#run').click();
      await page.locator('#response-content').filter({ hasText: 'Notebook' }).waitFor({ timeout: 15000 });
      await sleep(700);
      await shot('04-response.png');
      const suite = page.locator('#suite-tree .tree-row').filter({ hasText: 'Orders API flow' }).first();
      await suite.waitFor({ timeout: 10000 });
      await suite.click();
      await sleep(500);
      await page.locator('#run-suite').click();
      await page.locator('#console-output').filter({ hasText: 'Run complete' }).waitFor({ timeout: 30000 });
      await sleep(900);
      await shot('05-suite-run.png');
      const result = { screenshots: shots };
      if (args.video) {
        const recorded = await finishVideo(context, path.join(dir, 'workbench'));
        Object.assign(result, recorded);
      } else {
        await context.close();
      }
      return result;
    } finally {
      viewer.stop();
    }
  });

  await scenario('terminal', async () => {
    const cli = resolveCli();
    const dir = path.join(args.out, 'terminal');
    fs.mkdirSync(dir, { recursive: true });
    const cliArgs = ['run', 'suite', 'Orders API flow', '--workspace', 'demo', '--env', 'demo', '--agent'];
    const run = await runProcess(process.execPath, [cli, ...cliArgs], { cwd: repoRoot, env: { ...process.env } });
    if (run.code !== 0) throw new Error(`demo CLI run failed (${run.code}):\n${run.stderr.slice(-1000)}`);
    const lines = (run.stdout + run.stderr)
      .split(/\r?\n/)
      .filter((line) => !line.startsWith('[ModuleLoader]'))
      .filter((line, index, all) => line !== '' || (index > 0 && all[index - 1] !== ''))
      .join('\n')
      .trim()
      .split('\n');
    const command = `http-forge ${cliArgs.map((part) => /\s/.test(part) ? JSON.stringify(part) : part).join(' ')}`;
    const transcript = path.join(dir, 'transcript.txt');
    fs.writeFileSync(transcript, `$ ${command}\n${lines.join('\n')}\n`);

    const context = await browser.newContext({
      viewport: { width: 1320, height: 820 },
      ...(args.video ? { recordVideo: { dir: path.join(dir, 'raw'), size: { width: 1320, height: 820 } } } : {}),
    });
    const page = await context.newPage();
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;height:100%;background:#0d1117;font-family:'DejaVu Sans Mono','Liberation Mono',monospace;color:#e6edf3}
      .stage{height:100%;box-sizing:border-box;padding:28px 32px;display:flex;align-items:stretch}
      .term{flex:1;background:#161b22;border:1px solid #30363d;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,.45)}
      .bar{height:44px;background:#21262d;border-bottom:1px solid #30363d;display:flex;align-items:center;gap:8px;padding:0 16px;color:#8b949e;font-size:14px}
      .dot{width:12px;height:12px;border-radius:50%;display:inline-block}.r{background:#ff5f56}.y{background:#ffbd2e}.g{background:#27c93f}
      .title{margin-left:8px}
      .body{padding:22px 24px;font-size:16px;line-height:1.55;white-space:pre-wrap;word-break:break-word}
      .prompt{color:#7ee787}.cmd{color:#e6edf3}.out{color:#c9d1d9}.out.strong{color:#7ee787}
      </style></head><body><div class="stage"><div class="term"><div class="bar">
      <span class="dot r"></span><span class="dot y"></span><span class="dot g"></span>
      <span class="title">http-forge · demo workspace</span></div><div class="body" id="term"></div></div></div></body></html>`;
    await page.setContent(html);
    await sleep(500);
    // Type the command, then reveal the real output line by line.
    await page.evaluate(() => {
      const el = document.getElementById('term');
      const line = document.createElement('div');
      const p = document.createElement('span'); p.className = 'prompt'; p.textContent = '$ ';
      const c = document.createElement('span'); c.className = 'cmd';
      line.append(p, c); el.append(line);
    });
    for (const ch of command) {
      await page.evaluate((value) => document.querySelector('#term .cmd').insertAdjacentText('beforeend', value), ch);
      await sleep(16);
    }
    await sleep(450);
    for (const raw of lines) {
      const highlight = /"(status|summary)"|passed|allPassed/.test(raw);
      await page.evaluate(({ text, highlight }) => {
        const el = document.getElementById('term');
        const div = document.createElement('div');
        div.className = `out${highlight ? ' strong' : ''}`;
        div.textContent = text;
        el.append(div);
      }, { text: raw, highlight });
      await sleep(raw.trim() === '' ? 60 : 160);
    }
    await sleep(1500);
    const screenshot = path.join(dir, 'terminal.png');
    await page.screenshot({ path: screenshot });
    const result = { transcript, screenshots: [screenshot] };
    if (args.video) Object.assign(result, await finishVideo(context, path.join(dir, 'terminal')));
    else await context.close();
    return result;
  });

  fs.writeFileSync(path.join(args.out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`\nDone: ${path.relative(repoRoot, args.out)}/manifest.json`);
} finally {
  if (browser) await browser.close().catch(() => {});
  cleanup();
}
