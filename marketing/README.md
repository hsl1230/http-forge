# HTTP Forge marketing workspace

Repo-only campaign material for HTTP Forge. Nothing in this folder requires
personal tokens, paid services, or a cloud account.

## Layout

```
marketing/
  README.md                 ← this file
  <version>/
    README.md               ← launch plan and checklist for that release
    utm-canonical-map.md    ← canonical URLs and UTM link table
    social-posts.md         ← ready-to-post drafts
    landing/*.md            ← SEO landing pages (built into /guides/ on the docs site)
    assets/                 ← social images (e.g. LinkedIn cover), copied to the release bundle
```

Landing page drafts carry YAML front matter (`title`, `description`, `slug`,
`primaryKeyword`, `utmCampaign`). The site generator reads them and publishes
them at `/guides/<slug>.html`; the marketing bundle script copies them next to
the other release assets.

## Commands

```bash
# Static docs/landing site -> site-dist/ (gitignored)
npm run site:build

# Release bundle -> marketing-dist/<version>/ (gitignored)
npm run marketing:build

# Optional reproducible demo recordings -> scripts/demo/out/ (gitignored)
npm run demo:capture
```

## Automation

- `.github/workflows/pages.yml` builds `site-dist/` and deploys it with GitHub
  Pages (`GITHUB_TOKEN`/Pages built-ins only). It never creates tags or releases.
- `.github/workflows/marketing.yml` builds the site and the release bundle and
  uploads them as workflow artifacts. It also never creates tags or releases.

Both workflows run on `main` or on manual dispatch. The extension release
itself remains a manual step; see `marketing/<version>/README.md`.
