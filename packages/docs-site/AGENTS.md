# @rnw-community/docs-site

Private VitePress site for all published packages. The site reads the original Markdown under `packages/` so edit
links and last-updated dates point to the tracked files. Keep package content in its source directory.

## Commands

Run from this package with dependencies installed at the repository root.

```bash
bun run docs:dev
bun run docs:build
bun run docs:preview
```

For the desktop Lighthouse check, build with the same canonical URLs as the preview and run the pinned Lighthouse CI
from this package. Set `CHROME_PATH` to the local Chrome or Chromium executable if automatic discovery fails.

```bash
DOCS_SITE_URL=http://localhost:4173/rnw-community/ bun run docs:build
bunx --no-install lhci autorun
```

## Site structure

- The root `llms.txt` supplies category order, package names and descriptions. Each public workspace needs one entry
  in the existing format. Private packages stay out of the catalog.
- `.vitepress/config.mts` maps this package's `index.md` to the home page and each published `readme.md` to
  `/<package>/`. The sidebar follows the catalog and expands nested `docs/` directories.
- Links to other published packages stay on the site. Relative links to other repository files, including Markdown in
  `src/`, go to GitHub. Missing relative targets fail the build. Heading IDs use the repository's GitHub slugger.
- Inline code uses `v-pre` to preserve template expressions. Vue resolves from VitePress because the package Markdown
  lives outside the site workspace.
- Heading fragments on relative Markdown links must exist in the target file. A missing one fails the build.
- The build writes the published Markdown pages and each package's `llms.txt` and `llms-full.txt` alongside the HTML
  in `.vitepress/dist`. Relative links in those raw files that point at anything not published are rewritten to GitHub,
  and the build fails if any remaining relative link does not resolve to an emitted file. The site index links to these
  raw files. The combined `llms-full.txt` follows sidebar order.

## Deployment

The docs workflow builds on a GitHub-hosted runner for every pull request, master push and manual run, with no path
filter, because link targets live all over the repository. Pull requests build with the preview URL and check the home
and payments pages with Lighthouse: each category must score at least 0.95 across three runs by median. Master and
manual runs upload the Pages artifact, and a separate job deploys it on master.
