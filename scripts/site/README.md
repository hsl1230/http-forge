# Docs and landing site

Static, dependency-light site generated from repository content.

## Build

```bash
npm ci            # declares marked in devDependencies
npm run site:build
```

Output goes to `site-dist/` (gitignored). The build fails if internal
`href`/`src` links point at missing files.

## Sources

| Source | Output |
|---|---|
| `scripts/site/content/home.md` | `/index.html` (landing page) |
| `docs/user-guide/*.md` | `/docs/*.html` and `/docs/index.html` |
| `docs/articles/*.md` (except internal publishing/social files) | `/articles/*.html` and `/articles/index.html` |
| `marketing/<version>/landing/*.md` | `/guides/<slug>.html` and `/guides/index.html` |

Markdown links to other published pages become site links. Links to files
outside the site become GitHub links. Referenced images and other local assets
are copied into `site-dist/assets/`. `llms.txt`, `robots.txt`, `sitemap.xml`,
`.nojekyll`, and `404.html` are generated.

Local preview:

```bash
python3 -m http.server 4173 --directory site-dist
# open http://127.0.0.1:4173/
```

## GitHub Pages

`.github/workflows/pages.yml` builds and deploys on pushes to `main` (and on
manual dispatch). It uses `GITHUB_TOKEN` and the `pages` environment only — no
personal tokens. It does not create tags or releases.

**One-time repository setting:** enable Pages under **Settings → Pages → Build
and deployment → Source = GitHub Actions** (or use the `github-pages`
environment created by the first run). No custom domain/CNAME is configured;
the canonical base is `https://hsl1230.github.io/http-forge/`.

Search-engine verification is driven by GitHub Actions repository
variables (Settings → Secrets and variables → Actions → Variables):

- `GOOGLE_SITE_VERIFICATION` — the token (or full `<meta>` tag) from Google
  Search Console's HTML-tag verification method.
- `BING_SITE_VERIFICATION` — the `msvalidate.01` token from Bing Webmaster
  Tools, if you verify manually instead of importing from Search Console.
- `SITE_URL` — optional canonical base override for a custom domain.

The Pages workflow passes these to `npm run site:build`, which emits the
corresponding `<meta>` tags. Add or change a variable, then re-run the **Docs
site** workflow so the new `<head>` is deployed.

Override the canonical base for a custom domain:

```bash
SITE_URL=https://example.com/http-forge npm run site:build
```

Set the same `SITE_URL` in the workflow once a domain exists. UTM conventions
and canonical URLs live in `marketing/<version>/utm-canonical-map.md`.
