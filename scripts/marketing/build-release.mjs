#!/usr/bin/env node
/**
 * Build a repo-only release marketing bundle under marketing-dist/<version>/.
 * No network, tokens, tags, or releases are involved.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');
const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
const version = pkg.version;
const out = path.join(repoRoot, 'marketing-dist', version);
const marketingDir = path.join(repoRoot, 'marketing', version);
const siteBase = (process.env.SITE_URL || 'https://hsl1230.github.io/http-forge').replace(/\/+$/, '');

if (!fs.existsSync(marketingDir)) {
  console.error(`No marketing folder for version ${version}: ${path.relative(repoRoot, marketingDir)}`);
  process.exit(2);
}
const changelog = fs.readFileSync(path.join(repoRoot, 'CHANGELOG.md'), 'utf8');
const heading = `## ${version}`;
const start = changelog.indexOf(heading);
if (start === -1) {
  console.error(`CHANGELOG.md has no top-level section for ${version}`);
  process.exit(2);
}
let rest = changelog.slice(start + heading.length);
const next = rest.search(/\n## /);
if (next !== -1) rest = rest.slice(0, next);
const dateMatch = rest.match(/^\s*-\s*(\d{4}-\d{2}-\d{2})\s*\n/);
const releaseDate = dateMatch ? dateMatch[1] : '';
const section = (dateMatch ? rest.slice(dateMatch[0].length) : rest).trim();

function parseFrontMatter(text) {
  if (!text.startsWith('---\n')) return {};
  const end = text.indexOf('\n---', 4);
  if (end === -1) return {};
  const data = {};
  for (const line of text.slice(4, end).split('\n')) {
    const match = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (match) data[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return data;
}

function firstHeading(text) {
  const match = text.match(/^#\s+(.+)$/m);
  return match ? match[1].replace(/[`*_]/g, '').trim() : '';
}

function firstParagraph(text) {
  const stripped = text.replace(/^---[\s\S]*?---\s*/, '').replace(/^#\s+.+$/m, '');
  for (const block of stripped.split(/\n{2,}/)) {
    const trimmed = block.trim();
    if (!trimmed || /^(#|\||>|-|<|```)/.test(trimmed)) continue;
    const plain = trimmed
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[#>*_`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (plain) return plain.length > 180 ? `${plain.slice(0, 177)}...` : plain;
  }
  return '';
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const releaseNotes = `# HTTP Forge ${version}

${releaseDate ? `Released ${releaseDate}\n\n` : ''}${section}

## Links

- Docs site: ${siteBase}/
- Changelog: https://github.com/hsl1230/http-forge/blob/main/CHANGELOG.md
- VS Code Marketplace: https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge
- MCP write safety: ${siteBase}/docs/mcp-server.html#write-safety
- Demo workspace: https://github.com/hsl1230/http-forge/tree/main/demo

The extension release itself is published manually. This bundle was generated from repository content.
`;
fs.writeFileSync(path.join(out, 'release-notes.md'), releaseNotes);

const landingDir = path.join(marketingDir, 'landing');
const landing = [];
if (fs.existsSync(landingDir)) {
  fs.mkdirSync(path.join(out, 'landing'), { recursive: true });
  for (const file of fs.readdirSync(landingDir).filter((name) => name.endsWith('.md')).sort()) {
    const raw = fs.readFileSync(path.join(landingDir, file), 'utf8');
    const meta = parseFrontMatter(raw);
    const slug = meta.slug || file.replace(/\.md$/, '');
    landing.push({
      file,
      slug,
      title: meta.title || firstHeading(raw),
      description: meta.description || firstParagraph(raw),
      primaryKeyword: meta.primaryKeyword || '',
      utmCampaign: meta.utmCampaign || '',
      canonical: `${siteBase}/guides/${slug}.html`,
    });
    fs.copyFileSync(path.join(landingDir, file), path.join(out, 'landing', file));
  }
}

const articleDir = path.join(repoRoot, 'docs/articles');
const articles = [];
if (fs.existsSync(articleDir)) {
  for (const file of fs.readdirSync(articleDir).filter((name) => name.endsWith('.md') && !['publishing-metadata.md', 'social-posts.md'].includes(name)).sort()) {
    const slug = file.replace(/\.md$/, '');
    const raw = fs.readFileSync(path.join(articleDir, file), 'utf8');
    const meta = parseFrontMatter(raw);
    articles.push({ file, slug, title: meta.title || firstHeading(raw), description: meta.description || firstParagraph(raw), canonical: `${siteBase}/articles/${slug}.html` });
  }
}

for (const file of ['README.md', 'utm-canonical-map.md', 'social-posts.md']) {
  const source = path.join(marketingDir, file);
  if (fs.existsSync(source)) fs.copyFileSync(source, path.join(out, file));
}
const assetsDir = path.join(marketingDir, 'assets');
if (fs.existsSync(assetsDir)) {
  fs.cpSync(assetsDir, path.join(out, 'assets'), { recursive: true });
}

fs.writeFileSync(path.join(out, 'seo-metadata.json'), `${JSON.stringify({
  version,
  siteBase,
  generatedFrom: 'CHANGELOG.md, docs/articles, marketing landing pages',
  landing,
  articles,
}, null, 2)}\n`);

fs.writeFileSync(path.join(out, 'manifest.json'), `${JSON.stringify({
  version,
  siteBase,
  files: fs.readdirSync(out).sort(),
  releaseAutomation: 'none — manual publishing only',
}, null, 2)}\n`);

console.log(`Marketing bundle built: ${path.relative(repoRoot, out)}/ (${landing.length} landing pages, ${articles.length} articles)`);
