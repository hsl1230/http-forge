import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(here, '../..');

export function resolvePlaywright() {
  const candidates = [
    process.env.HTTP_FORGE_PLAYWRIGHT,
    'playwright',
    path.resolve(repoRoot, '../http-forge.playwright/node_modules/playwright'),
  ].filter(Boolean);
  const require = createRequire(path.join(repoRoot, 'package.json'));
  for (const candidate of candidates) {
    try {
      return require(typeof candidate === 'string' && candidate.startsWith('/') ? candidate : candidate);
    } catch {
      // try next candidate
    }
  }
  throw new Error('Playwright not found. Run `npm i -D playwright`, or set HTTP_FORGE_PLAYWRIGHT to a playwright module path.');
}

export function resolveCli() {
  if (process.env.HTTP_FORGE_CLI) return process.env.HTTP_FORGE_CLI;
  const candidates = [
    path.resolve(repoRoot, 'node_modules/@http-forge/cli/dist/cli.js'),
    path.resolve(repoRoot, '../http-forge.cli/dist/cli.js'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('HTTP Forge CLI not found. Build ../http-forge.cli or set HTTP_FORGE_CLI=/path/to/http-forge.cli/dist/cli.js.');
}

export function requireFfmpeg() {
  const probe = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  if (probe.error || probe.status !== 0) {
    throw new Error('ffmpeg was not found on PATH. Install ffmpeg or pass --no-video.');
  }
  return true;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export { sleep };
export const commandTimeoutMs = Number(process.env.DEMO_COMMAND_TIMEOUT_MS || 300000);

export function startMock() {
  const mock = spawn(process.execPath, ['demo/mock-server.mjs'], {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  });
  let stderr = '';
  mock.stderr.on('data', (chunk) => { stderr += chunk; });
  return {
    process: mock,
    stderr: () => stderr,
    stop: () => stopChild(mock),
  };
}

export async function waitForMock(port = Number(process.env.DEMO_API_PORT || 4317)) {
  const url = `http://127.0.0.1:${port}/health`;
  const started = Date.now();
  while (Date.now() - started < 15000) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // server not up yet
    }
    await sleep(150);
  }
  throw new Error(`Demo mock server did not become ready at ${url}`);
}

export function startViewer() {
  const cli = resolveCli();
  const viewer = spawn(process.execPath, [
    cli, 'view', '--workspace', 'demo', '--env', 'demo', '--port', '0', '--json',
  ], {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  });
  let stderr = '';
  viewer.stderr.on('data', (chunk) => { stderr += chunk; });
  const meta = new Promise((resolve, reject) => {
    let stdout = '';
    const timer = setTimeout(() => reject(new Error(`Viewer did not print metadata in time.\n${stderr}`)), 30000);
    viewer.stdout.on('data', (chunk) => {
      stdout += chunk;
      const newline = stdout.indexOf('\n');
      if (newline === -1) return;
      try {
        const parsed = JSON.parse(stdout.slice(0, newline));
        clearTimeout(timer);
        resolve(parsed);
      } catch (error) {
        clearTimeout(timer);
        reject(error);
      }
    });
    viewer.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Viewer exited early (${code}).\n${stderr}`));
    });
  });
  return {
    process: viewer,
    meta,
    stderr: () => stderr,
    stop: () => stopChild(viewer),
  };
}

export function stopChild(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  try {
    child.kill('SIGTERM');
    setTimeout(() => {
      if (child.exitCode === null) child.kill('SIGKILL');
    }, 1500).unref();
  } catch {
    // already gone
  }
}

export function runProcess(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', (code) => resolve({ code, stdout, stderr }));
  });
}

export async function convertRecording(webmPath, outBase, { gifWidth = 1200, fps = 10 } = {}) {
  const mp4Path = `${outBase}.mp4`;
  const gifPath = `${outBase}.gif`;
  const mp4 = await runProcess('ffmpeg', [
    '-y', '-i', webmPath, '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-crf', '24', '-preset', 'medium', '-movflags', '+faststart', mp4Path,
  ]);
  if (mp4.code !== 0) throw new Error(`ffmpeg mp4 failed: ${mp4.stderr.slice(-800)}`);
  const gif = await runProcess('ffmpeg', [
    '-y', '-i', webmPath, '-vf',
    `fps=${fps},scale=${gifWidth}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer`,
    gifPath,
  ]);
  if (gif.code !== 0) throw new Error(`ffmpeg gif failed: ${gif.stderr.slice(-800)}`);
  return { mp4: mp4Path, gif: gifPath };
}

export function parseDemoArgs(argv) {
  const args = { scenario: 'all', out: path.join(repoRoot, 'scripts/demo/out'), video: true };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--scenario') args.scenario = argv[++i];
    else if (arg === '--out') args.out = path.resolve(argv[++i]);
    else if (arg === '--no-video') args.video = false;
    else if (arg === '--help' || arg === '-h') args.help = true;
  }
  return args;
}
