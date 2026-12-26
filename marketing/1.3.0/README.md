# HTTP Forge 1.3.0 launch pack

**Status: unreleased.** Version `1.3.0` is in `package.json` and the CHANGELOG,
but do not tag, publish a Marketplace build, or create a GitHub Release until
the checklist below is complete. Nothing in this folder or its workflows does
those things automatically.

## Positioning

Lead with the loop: **Design or Discover → Generate → Edit → Run → Report → Fix**.
Competitor names are allowed in SEO titles/metadata and comparison pages, not in
social hooks or the opening line of a talk/video. Do not claim automation the
product does not ship. This release is about safer, more inspectable agent
workflows, not "fully autonomous" testing.

## What is in 1.3.0

See [CHANGELOG.md](../../CHANGELOG.md) for the complete list. Headline items:

- MCP profile default is now `execution` (read/run/diagnose); authoring is
  opt-in with `"toolProfile": "author"` or `"full"`.
- Replacement/deletion writes require a preview (`dryRun: true`) and the
  returned `previewHash`; proposals persist across restarts.
- The extension's MCP tools share the envelope, output budget, and redaction
  boundary; flat run tools are covered too.
- Test Suite diagnosis renders expandable cross-request cascade groups.
- Inline Copilot Chat request/response/chat/history data is treated as
  untrusted evidence and redacted.

## Assets

| Asset | Where | Built/used by |
|---|---|---|
| 4 SEO landing pages | `landing/*.md`, published at `/guides/<slug>.html` | `npm run site:build` |
| 7 article pages | `docs/articles/*.md`, published at `/articles/<slug>.html` | `npm run site:build` |
| Docs site | `site-dist/` | `.github/workflows/pages.yml` |
| Social drafts | `social-posts.md` | copy/paste (manual) |
| LinkedIn/X cover | `assets/linkedin-safe-agent-cover.png` (+ `.html` source) | attach to post #1/#4 |
| UTM + canonical map | `utm-canonical-map.md` | copy/paste (manual) |
| Release notes | `marketing-dist/1.3.0/release-notes.md` | `npm run marketing:build` |
| Demo workspace | `demo/` | `node demo/mock-server.mjs` |
| Demo recordings | `scripts/demo/out/` | `npm run demo:capture` |
| Existing screenshots/GIFs | `resources/screenshots/`, `docs/videos/` | already in repo |

The demo capture script produces MP4/GIF plus stills locally from the real CLI
and workbench. Outputs are gitignored; upload only the clips you need to the
release post or social platform.

## Publish order (manual)

1. **Verify docs site.** Merge to `main`, enable Pages with Source = GitHub
   Actions, run the Pages workflow, and confirm the canonical URLs in
   `utm-canonical-map.md` resolve. The default base URL is
   `https://hsl1230.github.io/http-forge/` with no custom domain.
2. **Build the marketing bundle.** Run `npm run marketing:build` or download the
   `marketing-bundle` artifact from the Marketing workflow. Use its
   `release-notes.md` as the GitHub Release body.
3. **Publish the release** through the existing manual process (Marketplace
   package, tag, GitHub Release). Automation in this repo must not create tags
   or releases.
4. **Publish the landing pages.** They are live when the Pages workflow
   deploys. Share the four guide URLs using links from `utm-canonical-map.md`.
5. **Syndicate articles.** Use `docs/articles/publishing-metadata.md` for
   platform front matter; its canonical URLs point at the docs site pages.
   Publish articles on separate days, as noted in `docs/articles/social-posts.md`.
6. **Post social drafts** from `social-posts.md` one platform at a time.
   Disclose authorship where required (Reddit).

## Verification before launch

```bash
npm run site:build     # prints page count and fails on broken internal links
npm run marketing:build
npm run demo:capture -- --scenario all
```

Check that `site-dist/` contains `index.html`, `guides/`, `articles/`, `docs/`,
`robots.txt`, `sitemap.xml`, `llms.txt`, and that `marketing-dist/1.3.0/`
contains release notes, the canonical map, social drafts, landing copies, and
`seo-metadata.json`.
