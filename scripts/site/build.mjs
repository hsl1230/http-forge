#!/usr/bin/env node
/**
 * Dependency-light static site generator for HTTP Forge.
 *
 * Sources:
 *   - scripts/site/content/home.md            -> /index.html
 *   - docs/user-guide/*.md                    -> /docs/*.html
 *   - docs/articles/*.md (public)             -> /articles/*.html
 *   - marketing/<version>/landing/*.md        -> /guides/*.html
 *
 * Output: site-dist/ (gitignored). Deployed by .github/workflows/pages.yml.
 * No custom domain is assumed; canonical URLs use GitHub Pages unless SITE_URL is set.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');
const outRoot = path.resolve(repoRoot, process.env.SITE_OUT || 'site-dist');
const SITE_URL = `${(process.env.SITE_URL || 'https://hsl1230.github.io/http-forge').replace(/\/+$/, '')}/`;
const REPO_URL = 'https://github.com/hsl1230/http-forge';
const MARKETPLACE_URL = 'https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge';
const version = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')).version;
const landingRoot = path.join(repoRoot, 'marketing');

const toPosix = (value) => value.split(path.sep).join('/');
const stripMd = (text) => text
  .replace(/```[\s\S]*?```/g, ' ')
  .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/<[^>]+>/g, ' ')
  .replace(/[#>*_`~|-]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();
const escapeHtml = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function parseFrontMatter(text) {
  if (!text.startsWith('---\n')) return { data: {}, body: text };
  const end = text.indexOf('\n---', 4);
  if (end === -1) return { data: {}, body: text };
  const data = {};
  for (const line of text.slice(4, end).split('\n')) {
    const match = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!match) continue;
    data[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return { data, body: text.slice(end + 4).replace(/^\r?\n/, '') };
}

function firstHeading(text) {
  const match = text.match(/^#\s+(.+)$/m);
  return match ? stripMd(match[1]) : '';
}

function firstParagraph(text) {
  const withoutTitle = text.replace(/^---[\s\S]*?---\s*/, '').replace(/^#\s+.+$/m, '');
  for (const block of withoutTitle.split(/\n{2,}/)) {
    const trimmed = block.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('|') || trimmed.startsWith('>') || trimmed.startsWith('-') || trimmed.startsWith('<') || trimmed.startsWith('```')) continue;
    const plain = stripMd(trimmed);
    if (plain) return plain.length > 180 ? `${plain.slice(0, 177)}...` : plain;
  }
  return '';
}

function slugify(text) {
  // Mirror GitHub's heading slug rules: lowercase, drop punctuation/emoji,
  // and replace every space with a hyphen. Em dashes and plus signs disappear,
  // which can leave two adjacent spaces (and therefore `--`) in the anchor.
  const plain = String(text)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[`*~]/g, '')
    .toLowerCase();
  return plain.replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/ /g, '-');
}

const assets = new Map();
const pages = new Map();
const sourceToPage = new Map();
const pageBySlug = new Map();

function addPage(page) {
  pages.set(page.pagePath, page);
  if (page.source) sourceToPage.set(page.source, page.pagePath);
  if (page.slug) pageBySlug.set(page.slug, page.pagePath);
  return page;
}

function urlFor(fromPage, targetPage) {
  const relative = path.posix.relative(path.posix.dirname(fromPage), targetPage);
  return relative || 'index.html';
}

function copyAsset(repoRel, fromPage) {
  const clean = repoRel.replace(/^\/+/, '');
  if (!assets.has(clean)) {
    const source = path.join(repoRoot, clean);
    if (!source.startsWith(repoRoot) || !fs.existsSync(source) || !fs.statSync(source).isFile()) return null;
    const target = path.join(outRoot, 'assets', clean);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
    assets.set(clean, true);
  }
  return urlFor(fromPage, `assets/${clean}`);
}

function sitePageTarget(candidate) {
  const clean = candidate.replace(/^\/+/, '');
  if (pages.has(clean)) return clean;
  if (clean === '') return 'index.html';
  return null;
}

function makeResolver(page) {
  const sitemap = new Map();
  for (const entry of pages.values()) {
    if (entry.source) sitemap.set(entry.source, entry.pagePath);
    if (entry.canonicalPath) sitemap.set(entry.canonicalPath, entry.pagePath);
  }
  // Additional aliases map GitHub/root source paths to generated pages.
  sitemap.set('README.md', 'index.html');
  sitemap.set('docs/user-guide/index.md', 'docs/index.html');
  sitemap.set('llms.txt', 'llms.txt');
  const pageForPath = (abs) => {
    const rel = toPosix(path.relative(repoRoot, abs));
    if (rel.startsWith('..')) {
      const parts = rel.split('/');
      const repo = parts[1];
      const rest = parts.slice(2).join('/') || 'README.md';
      if (repo && /^http-forge(\.[\w-]+)?$/.test(repo)) {
        return `https://github.com/hsl1230/${repo}/blob/main/${rest}`;
      }
      return null;
    }
    if (sitemap.has(rel)) {
      return urlFor(page.pagePath, sitemap.get(rel));
    }
    const source = path.join(repoRoot, rel);
    if (fs.existsSync(source) && fs.statSync(source).isFile()) {
      if (/\.md$/i.test(rel)) return `${REPO_URL}/blob/main/${rel}`;
      const url = copyAsset(rel, page.pagePath);
      if (url) return url;
    }
    if (fs.existsSync(source) && fs.statSync(source).isDirectory()) {
      return `${REPO_URL}/tree/main/${rel}`;
    }
    return rel.startsWith('http') ? rel : `${REPO_URL}/blob/main/${rel}`;
  };

  const resolve = (value, attr) => {
    if (!value || /^(?:[a-z][a-z0-9+.-]*:|#)/i.test(value)) {
      if (/^https:\/\/raw\.githubusercontent\.com\/hsl1230\/http-forge\/main\//.test(value)) {
        const rel = value.replace(/^https:\/\/raw\.githubusercontent\.com\/hsl1230\/http-forge\/main\//, '').split(/[?#]/)[0];
        const url = copyAsset(rel, page.pagePath);
        if (url) return url;
      }
      return value;
    }
    const prefix = value.startsWith('/') ? '' : './';
    const withoutHash = value.split('#')[0];
    const hash = value.includes('#') ? `#${value.split('#').slice(1).join('#')}` : '';
    if (value.startsWith('/')) {
      const direct = sitePageTarget(withoutHash);
      if (direct) return urlFor(page.pagePath, direct) + hash;
    }
    const resolved = value.startsWith('/')
      ? path.resolve(repoRoot, withoutHash.replace(/^\/+/, ''))
      : path.resolve(repoRoot, path.dirname(page.source || 'README.md'), withoutHash);
    const result = pageForPath(resolved);
    return result ? `${result}${hash}` : `${prefix}${value}`;
  };

  return {
    rewrite(html) {
      return html.replace(/(\s(?:href|src)=)(["'])([^"']+)\2/g, (full, attr, quote, value) => {
        const changed = resolve(value);
        return `${attr}${quote}${changed}${quote}`;
      });
    },
  };
}

function renderMarkdown(markdown) {
  const ids = new Map();
  const renderer = new marked.Renderer();
  renderer.heading = (text, level, raw) => {
    const base = slugify(raw || text) || 'section';
    const count = ids.get(base) || 0;
    ids.set(base, count + 1);
    const id = count ? `${base}-${count}` : base;
    const anchor = level >= 2 && level <= 4 ? `<a class="anchor" href="#${id}" aria-hidden="true">#</a>` : '';
    return `<h${level} id="${id}">${text}${anchor}</h${level}>\n`;
  };
  return marked.parse(markdown, { renderer, mangle: false, headerIds: false, gfm: true });
}

function verificationToken(value) {
  const raw = (value || '').trim();
  if (!raw) return '';
  const meta = raw.match(/content=(["'])(.*?)\1/i);
  return meta ? meta[2] : raw;
}
const googleVerification = verificationToken(process.env.GOOGLE_SITE_VERIFICATION);
const bingVerification = verificationToken(process.env.BING_SITE_VERIFICATION);

const cssSource = path.join(here, 'styles.css');
const cssTarget = path.join(outRoot, 'assets/site.css');
fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(path.dirname(cssTarget), { recursive: true });
fs.copyFileSync(cssSource, cssTarget);

// Register pages first so links between them resolve.
const homeSource = 'scripts/site/content/home.md';
const homeFile = path.join(repoRoot, homeSource);
if (!fs.existsSync(homeFile)) throw new Error(`Missing home content: ${homeSource}`);
const homeParsed = parseFrontMatter(fs.readFileSync(homeFile, 'utf8'));
addPage({
  pagePath: 'index.html',
  source: homeSource,
  title: homeParsed.data.title || 'API testing that closes the loop',
  description: homeParsed.data.description || 'HTTP Forge is a local-first API client for VS Code, CLI, and AI agents: design or discover APIs, generate tests, run them, report, and fix.',
  section: 'home',
  body: homeParsed.body,
});

const docsDir = path.join(repoRoot, 'docs/user-guide');
const docsFiles = fs.readdirSync(docsDir).filter((name) => name.endsWith('.md')).sort();
const docsEntries = [];
for (const file of docsFiles) {
  const slug = file.replace(/\.md$/, '');
  const pagePath = slug === 'index' ? 'docs/index.html' : `docs/${slug}.html`;
  const raw = fs.readFileSync(path.join(docsDir, file), 'utf8');
  const parsed = parseFrontMatter(raw);
  const entry = addPage({
    pagePath,
    source: `docs/user-guide/${file}`,
    canonicalPath: `docs/user-guide/${file}`,
    slug,
    title: parsed.data.title || firstHeading(parsed.body) || slug,
    description: parsed.data.description || firstParagraph(parsed.body),
    section: 'docs',
    body: parsed.body,
  });
  docsEntries.push(entry);
}

const articleOrder = [
  'why-i-built-http-forge',
  'api-testing-with-http-forge-vs-playwright',
  'http-forge-ai-introduction',
  'run-postman-collections-in-ci-without-postman',
  'how-i-built-an-mcp-server',
  'discovering-api-endpoints-from-source',
  'why-i-built-a-cli',
];
const articlesDir = path.join(repoRoot, 'docs/articles');
const articleFiles = fs.existsSync(articlesDir)
  ? fs.readdirSync(articlesDir).filter((name) => name.endsWith('.md') && !['publishing-metadata.md', 'social-posts.md'].includes(name))
  : [];
articleFiles.sort((a, b) => {
  const ai = articleOrder.indexOf(a.replace(/\.md$/, ''));
  const bi = articleOrder.indexOf(b.replace(/\.md$/, ''));
  return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
});
const articleEntries = [];
for (const file of articleFiles) {
  const slug = file.replace(/\.md$/, '');
  const raw = fs.readFileSync(path.join(articlesDir, file), 'utf8');
  const parsed = parseFrontMatter(raw);
  const entry = addPage({
    pagePath: `articles/${slug}.html`,
    source: `docs/articles/${file}`,
    canonicalPath: `docs/articles/${file}`,
    slug,
    title: parsed.data.title || firstHeading(parsed.body) || slug,
    description: parsed.data.description || firstParagraph(parsed.body),
    section: 'articles',
    body: parsed.body,
  });
  articleEntries.push(entry);
}

// Landing/guide drafts live with the campaign so they can be published together.
const guideEntries = [];
if (fs.existsSync(landingRoot)) {
  for (const campaign of fs.readdirSync(landingRoot).sort()) {
    const dir = path.join(landingRoot, campaign, 'landing');
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.md')).sort()) {
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      const parsed = parseFrontMatter(raw);
      const slug = parsed.data.slug || file.replace(/\.md$/, '');
      const entry = addPage({
        pagePath: `guides/${slug}.html`,
        source: toPosix(path.join('marketing', campaign, 'landing', file)),
        slug,
        title: parsed.data.title || firstHeading(parsed.body) || slug,
        description: parsed.data.description || firstParagraph(parsed.body),
        primaryKeyword: parsed.data.primaryKeyword || '',
        section: 'guides',
        body: parsed.body,
        campaign,
      });
      guideEntries.push(entry);
    }
  }
}
addPage({
  pagePath: 'guides/index.html',
  source: null,
  title: 'Guides',
  description: 'Practical guides for running API tests in CI, using HTTP Forge with AI agents, and discovering endpoints from source code.',
  section: 'guides',
  generated: true,
});
addPage({
  pagePath: 'docs/index.html',
  source: null,
  title: 'Documentation',
  description: 'HTTP Forge documentation: getting started, CLI, MCP server, scripts, suites, environments, imports, and troubleshooting.',
  section: 'docs',
  generated: true,
});
addPage({
  pagePath: 'articles/index.html',
  source: null,
  title: 'Articles',
  description: 'Articles about building HTTP Forge, AI-driven API testing, and running Postman collections without Postman.',
  section: 'articles',
  generated: true,
});

function layout(page, content, { docsNav = '' } = {}) {
  const rel = (target) => urlFor(page.pagePath, target);
  const canonical = `${SITE_URL}${page.pagePath === 'index.html' ? '' : page.pagePath}`;
  const fullTitle = page.title.includes('HTTP Forge') ? page.title : `${page.title} | HTTP Forge`;
  const description = page.description || 'HTTP Forge — a local-first API client for VS Code, CLI, and AI agents.';
  const canonicalUrl = canonical.endsWith('/') ? canonical : canonical;
  copyAsset('resources/http-forge-icon.png', page.pagePath);
  const icon = rel('assets/resources/http-forge-icon.png');
  const jsonLd = page.section === 'home'
    ? `<script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'HTTP Forge',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Windows, macOS, Linux',
        description,
        url: SITE_URL,
        downloadUrl: MARKETPLACE_URL,
        license: 'https://opensource.org/licenses/MIT',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      })}</script>`
    : '';
  const navLink = (target, label, active) => `<a href="${rel(target)}"${active ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(fullTitle)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(canonicalUrl)}">
<meta name="robots" content="index,follow">
${googleVerification ? `<meta name="google-site-verification" content="${escapeHtml(googleVerification)}">` : ''}
${bingVerification ? `<meta name="msvalidate.01" content="${escapeHtml(bingVerification)}">` : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="HTTP Forge">
<meta property="og:title" content="${escapeHtml(fullTitle)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(canonicalUrl)}">
<meta property="og:image" content="${escapeHtml(new URL('assets/resources/screenshots/discovery-and-report.png', SITE_URL).toString())}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="${icon}">
<link rel="stylesheet" href="${rel('assets/site.css')}">
${jsonLd}
</head>
<body class="page-${page.section}">
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="${rel('index.html')}"><img src="${icon}" alt="" width="28" height="28"><span>HTTP Forge</span></a>
    <nav class="site-nav" aria-label="Main">
      ${navLink('index.html', 'Home', page.section === 'home')}
      ${navLink('guides/index.html', 'Guides', page.section === 'guides')}
      ${navLink('docs/index.html', 'Docs', page.section === 'docs')}
      ${navLink('articles/index.html', 'Articles', page.section === 'articles')}
      <a href="${REPO_URL}" rel="noopener">GitHub</a>
      <a class="cta-link" href="${MARKETPLACE_URL}" rel="noopener">Install ↗</a>
    </nav>
  </div>
</header>
${docsNav ? `<div class="wrap docs-shell">
  <aside class="docs-nav" aria-label="Documentation">${docsNav}</aside>
  <div class="docs-content">${content}</div>
</div>` : page.section === 'home' ? `<main>${content}</main>` : `<main class="wrap article-main">${content}</main>`}
<footer class="site-footer">
  <div class="wrap footer-inner">
    <div><strong>HTTP Forge</strong> · MIT licensed · v${escapeHtml(version)}</div>
    <div class="footer-links">
      <a href="${rel('docs/index.html')}">Docs</a>
      <a href="${rel('guides/index.html')}">Guides</a>
      <a href="${rel('articles/index.html')}">Articles</a>
      <a href="${REPO_URL}" rel="noopener">Source</a>
      <a href="${REPO_URL}/blob/main/CHANGELOG.md" rel="noopener">Changelog</a>
      <a href="${MARKETPLACE_URL}" rel="noopener">Marketplace</a>
    </div>
  </div>
</footer>
</body>
</html>
`;
}

function docsNavFor(currentPage) {
  const orderedSlugs = [];
  const indexMd = fs.readFileSync(path.join(docsDir, 'index.md'), 'utf8');
  for (const match of indexMd.matchAll(/\]\(([a-z0-9-]+)\.md(?:#[^)]*)?\)/gi)) {
    if (match[1] !== 'index' && !orderedSlugs.includes(match[1])) orderedSlugs.push(match[1]);
  }
  for (const entry of docsEntries) {
    if (entry.slug !== 'index' && !orderedSlugs.includes(entry.slug)) orderedSlugs.push(entry.slug);
  }
  const links = orderedSlugs.map((slug) => {
    const entry = pages.get(`docs/${slug}.html`);
    if (!entry) return '';
    const active = entry.pagePath === currentPage.pagePath ? ' aria-current="page"' : '';
    return `<a href="${urlFor(currentPage.pagePath, entry.pagePath)}"${active}>${escapeHtml(entry.title)}</a>`;
  }).join('\n      ');
  return `<a class="docs-home-link" href="${urlFor(currentPage.pagePath, 'docs/index.html')}"${currentPage.pagePath === 'docs/index.html' ? ' aria-current="page"' : ''}>Documentation home</a>\n      ${links}`;
}

function renderCard(entry, basePage) {
  return `<article class="card">
  <h2><a href="${urlFor(basePage.pagePath, entry.pagePath)}">${escapeHtml(entry.title)}</a></h2>
  <p>${escapeHtml(entry.description)}</p>
</article>`;
}

// Render every content page.
for (const entry of pages.values()) {
  if (entry.generated) continue;
  const resolver = makeResolver(entry);
  const html = renderMarkdown(entry.body);
  let finalHtml = resolver.rewrite(html);
  if (entry.section === 'docs') {
    finalHtml = `<div class="breadcrumb"><a href="${urlFor(entry.pagePath, 'index.html')}">Home</a> / <a href="${urlFor(entry.pagePath, 'docs/index.html')}">Docs</a></div>\n${finalHtml}`;
  }
  const target = path.join(outRoot, entry.pagePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, layout(entry, finalHtml, entry.section === 'docs' ? { docsNav: docsNavFor(entry) } : {}));
}

// Generated indexes.
const docsIndex = pages.get('docs/index.html');
{
  const sourceIndex = docsEntries.find((entry) => entry.slug === 'index');
  let html;
  if (sourceIndex) {
    const body = sourceIndex.body
      .replace(/^#\s+.+$/m, '')
      .replace(/\[Getting Started\]\(getting-started\.md\)/g, (match, offset) => match); // links are resolved below
    const resolver = makeResolver({ ...sourceIndex, pagePath: 'docs/index.html' });
    html = resolver.rewrite(renderMarkdown(body));
  } else {
    html = '';
  }
  const cards = docsEntries.filter((entry) => entry.slug !== 'index').map((entry) => renderCard(entry, docsIndex)).join('\n');
  const target = path.join(outRoot, 'docs/index.html');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, layout(docsIndex, `<div class="breadcrumb"><a href="${urlFor(docsIndex.pagePath, 'index.html')}">Home</a> / Docs</div>\n<div class="index-page">${html}<div class="card-grid">${cards}</div></div>`, { docsNav: docsNavFor(docsIndex) }));
}

const articlesIndex = pages.get('articles/index.html');
{
  const cards = articleEntries.map((entry) => renderCard(entry, articlesIndex)).join('\n');
  const html = `<div class="breadcrumb"><a href="${urlFor(articlesIndex.pagePath, 'index.html')}">Home</a> / Articles</div>
<h1>Articles</h1>
<p class="lede">Practical writing on API testing, AI agents, and building HTTP Forge in the open.</p>
<div class="card-grid">${cards}</div>`;
  fs.mkdirSync(path.dirname(path.join(outRoot, articlesIndex.pagePath)), { recursive: true });
  fs.writeFileSync(path.join(outRoot, articlesIndex.pagePath), layout(articlesIndex, html));
}

const guidesIndex = pages.get('guides/index.html');
{
  const cards = guideEntries.map((entry) => renderCard(entry, guidesIndex)).join('\n');
  const html = `<div class="breadcrumb"><a href="${urlFor(guidesIndex.pagePath, 'index.html')}">Home</a> / Guides</div>
<h1>Guides</h1>
<p class="lede">Start with the job you are trying to do.</p>
<div class="card-grid">${cards || '<p>Guides are being prepared.</p>'}</div>`;
  fs.mkdirSync(path.dirname(path.join(outRoot, guidesIndex.pagePath)), { recursive: true });
  fs.writeFileSync(path.join(outRoot, guidesIndex.pagePath), layout(guidesIndex, html));
}

// 404, robots, sitemap, llms.txt.
fs.writeFileSync(path.join(outRoot, '404.html'), layout({
  pagePath: '404.html', title: 'Page not found', section: 'home', description: 'Page not found',
}, `<main class="wrap article-main"><h1>Page not found</h1><p>That page moved or never existed. Start from the <a href="../index.html">home page</a> or the <a href="../docs/index.html">documentation</a>.</p></main>`));
fs.writeFileSync(path.join(outRoot, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`);
const sitemapPaths = [...pages.values()].map((page) => page.pagePath);
fs.writeFileSync(path.join(outRoot, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapPaths.map((pagePath) => `  <url><loc>${SITE_URL}${escapeHtml(pagePath === 'index.html' ? '' : pagePath)}</loc></url>`).join('\n')}\n</urlset>\n`);

let llms = fs.existsSync(path.join(repoRoot, 'llms.txt')) ? fs.readFileSync(path.join(repoRoot, 'llms.txt'), 'utf8') : '';
for (const entry of docsEntries) {
  if (entry.slug === 'index') llms = llms.replace(/https:\/\/github\.com\/hsl1230\/http-forge\/tree\/main\/docs\/user-guide/g, `${SITE_URL}docs/index.html`);
  else llms = llms.replaceAll(`https://github.com/hsl1230/http-forge/blob/main/docs/user-guide/${entry.slug}.md`, `${SITE_URL}${entry.pagePath}`);
}
for (const entry of articleEntries) {
  llms = llms.replaceAll(`https://github.com/hsl1230/http-forge/blob/main/docs/articles/${entry.slug}.md`, `${SITE_URL}${entry.pagePath}`);
}
fs.writeFileSync(path.join(outRoot, 'llms.txt'), llms);
fs.writeFileSync(path.join(outRoot, '.nojekyll'), '');

// Internal link check. Skips external URLs and mailto; validates local files
// and, for generated HTML targets, heading anchors as well.
const missing = [];
const idsByPage = new Map();
const collectIds = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) collectIds(full);
    else if (full.endsWith('.html')) {
      const rel = toPosix(path.relative(outRoot, full));
      idsByPage.set(rel, new Set([...fs.readFileSync(full, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((match) => match[1])));
    }
  }
};
collectIds(outRoot);
for (const entry of pages.values()) {
  const file = path.join(outRoot, entry.pagePath);
  if (!fs.existsSync(file)) continue;
  const html = fs.readFileSync(file, 'utf8');
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const value = match[1];
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) continue;
    const [pathPart, ...fragmentParts] = value.split('#');
    const fragment = fragmentParts.join('#');
    if (!pathPart) {
      if (fragment && idsByPage.get(entry.pagePath) && !idsByPage.get(entry.pagePath).has(fragment)) missing.push(`${entry.pagePath} -> ${value}`);
      continue;
    }
    const target = decodeURIComponent(pathPart.split('?')[0]);
    if (!target) continue;
    const resolved = path.resolve(path.dirname(file), target);
    const insideOut = path.relative(outRoot, resolved);
    if (insideOut.startsWith('..') || path.isAbsolute(insideOut)) {
      // A relative link that escapes site-dist/ cannot work on Pages; it must
      // be rewritten to an absolute GitHub URL by the resolver.
      missing.push(`${entry.pagePath} -> ${value} (escapes site output)`);
    } else if (!fs.existsSync(resolved)) {
      missing.push(`${entry.pagePath} -> ${value}`);
    } else if (fragment && resolved.endsWith('.html')) {
      const rel = toPosix(path.relative(outRoot, resolved));
      const ids = idsByPage.get(rel);
      if (ids && !ids.has(fragment)) missing.push(`${entry.pagePath} -> ${value} (missing anchor #${fragment})`);
    }
  }
}
if (missing.length) {
  console.error(`\nBroken internal links (${missing.length}):`);
  for (const item of [...new Set(missing)].slice(0, 40)) console.error(`  ${item}`);
  process.exitCode = 1;
}

const htmlFiles = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full);
    else if (full.endsWith('.html')) htmlFiles.push(full);
  }
})(outRoot);
console.log(`Site built: ${path.relative(repoRoot, outRoot)}/ (${htmlFiles.length} HTML pages, ${assets.size} assets, ${missing.length} broken links)`);
