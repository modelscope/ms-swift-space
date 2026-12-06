# ms-swift-space

## Website

**Live site:** [https://modelscope.github.io/ms-swift-space/](https://modelscope.github.io/ms-swift-space/)

## Purpose

This repository contains the public website for **ms-swift 5**: getting-started guides, training documentation, TrainBench guides, service documentation, benchmarks, and the **twinkle** component reference. It supports English and Chinese with versioned documentation routes.

The site uses [Next.js](https://nextjs.org/) and [Fumadocs](https://fumadocs.dev/), exports static files to `out/`, and requires no backend service.

Content comes from two public repositories:

- [modelscope/ms-swift](https://github.com/modelscope/ms-swift): `docs/v5/source_{zh,en}`, documentation assets, model and dataset catalogs, and news.
- [modelscope/twinkle](https://github.com/modelscope/twinkle): the component reference under `docs/source_{zh,en}`.

`content-sources.json` defines the published pages and source branches. Edit documentation in its upstream repository, not in generated `content/` files. Site code lives in `app/`, `components/`, and `lib/`.

## Publishing and Build

GitHub Pages must use **GitHub Actions** as its publishing source in the repository settings.

- A push to this repository's `main` branch runs `.github/workflows/deploy.yml`, builds the site, and deploys it to GitHub Pages.
- For a manual release, open **Actions → Deploy website to GitHub Pages → Run workflow** and select `main`.
- Pull requests targeting `main` run the build workflow without deployment. Manually running the **Build** workflow also only builds the site.

Each deployment checks out the latest commits from the branches in `content-sources.json`; no source commit is pinned.

The docs versions are `latest` plus every ms-swift release tag of 5.0.0 or newer, listed from newest to oldest. `latest` is built from ms-swift `main` once `main` reaches 5.0; until then from the ms-swift branch in `content-sources.json`, which is why it is `dev-swift-v5` today. Tags and `main` are read by `scripts/prepare-content.py` straight from GitHub (a shallow clone under `.temp/` when the local checkout lacks the commit), so the checkout itself is never switched. The twinkle branch should be `main` once twinkle reaches 1.0.

Upstream documentation changes alone do not trigger deployment. After publishing upstream changes, manually run the deployment workflow or push a site change to `main`.

CI uses Node.js 22, installs dependencies with `npm ci`, prepares content with `scripts/prepare-content.py`, exports the Next.js site, and uploads `out/` as the Pages artifact.

To reproduce the production build locally, first set up the source repositories as described below, then run:

```bash
npm ci
SITE_BASE_PATH=/ms-swift-space npm run build
```

`npm run build` already prepares content before building; do not run a second content-preparation process concurrently. `SITE_BASE_PATH=/ms-swift-space` sets the GitHub Pages project path. Leave it empty for local root-path previews. Local builds read the development branch from the current source checkout, so they do not pick up its upstream updates automatically; tags and `main` come from GitHub.

## Local Development and Debugging

Use **Node.js 22**, **Python 3**, and **Git**. Run the following commands from this repository's root.

### Set up content sources

For a fresh checkout, clone the public sources using the branches configured in `content-sources.json`:

```bash
mkdir -p .sources
git clone --depth 1 --branch dev-swift-v5 https://github.com/modelscope/ms-swift.git .sources/swift
git clone --depth 1 --branch dev-swift-v5 https://github.com/modelscope/twinkle.git .sources/twinkle
npm ci
```

Source lookup prefers `SWIFT_REPO_DIR` / `TWINKLE_REPO_DIR`, then `.sources/swift` / `.sources/twinkle`, then sibling checkouts. To use existing sibling repositories instead of the clones above:

```bash
export SWIFT_REPO_DIR="$PWD/../ms-swift"
export TWINKLE_REPO_DIR="$PWD/../twinkle"
```

### Start the development server

```bash
npm run dev -- --port 3000
```

Open [http://localhost:3000](http://localhost:3000). `npm run dev` prepares content and starts Next.js with hot reload for site code.

When the source repositories contain uncommitted documentation or asset changes, use:

```bash
ALLOW_DIRTY_SOURCES=1 npm run dev -- --port 3000
```

`ALLOW_DIRTY_SOURCES=1` is for local iteration only, not CI. Upstream source files are not watched directly: after editing them, regenerate content in another terminal using the same source-directory environment variables, or restart the development server:

```bash
ALLOW_DIRTY_SOURCES=1 npm run prepare-content
```

### Debug application code

Enable the Node.js inspector for server-side debugging:

```bash
ALLOW_DIRTY_SOURCES=1 npm run dev -- --port 3000 --inspect 127.0.0.1:9229
```

Attach your IDE using the debugger URL printed by Next.js. Use browser developer tools for client-side debugging.

### Build and preview the static site

Build without the production URL prefix, then serve the exported files:

```bash
ALLOW_DIRTY_SOURCES=1 SITE_BASE_PATH= npm run build
npx --yes http-server out -p 3001 -c-1
```

Open [http://localhost:3001](http://localhost:3001). The preview disables caching and serves versioned paths such as `/en/docs/latest/get-started/performance/` correctly. Rebuild after changes to refresh the static preview; use the development server for hot reload.
