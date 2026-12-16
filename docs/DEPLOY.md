# Deployment

All targets serve `apps/web/dist` (`pnpm build`) with the headers in `apps/web/public/_headers`.

| Target           | Setup                                                                                                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vercel           | Import the repo; `vercel.json` sets install, build, output and headers. Set `ENABLE_EXPERIMENTAL_COREPACK=1` so the pinned pnpm is used.                                              |
| Cloudflare Pages | Build command `pnpm build`, output `apps/web/dist`. Set `PNPM_VERSION` to the version in `packageManager` (the build image defaults to pnpm 10). `_headers` is copied from `public/`. |
| VPS (Docker)     | `docker compose -f deploy/docker-compose.yml up -d --build`; add `--profile https` and set `CHEZZ_DOMAIN` for TLS.                                                                    |
| Single file      | `pnpm build:single` writes `apps/web/dist-single/CheZZ.html` (3.5 MiB, lite Stockfish inside, single thread, no strong engine download). CI attaches it to every release.             |

## Requirements

- HTTPS, except on `localhost` (the service worker and installing the PWA need it).
- Everything is served from one origin. `Cross-Origin-Embedder-Policy: require-corp` blocks third-party scripts, fonts and
  images, so do not add any. The two cross-origin isolation headers are what enable the multi-threaded engine.
- The same headers are kept in three places and must change together: `apps/web/public/_headers` (Cloudflare Pages,
  Netlify), `vercel.json`, and `deploy/nginx/headers.conf` with `deploy/nginx/nginx.conf`.

## Output size

| Build                             | Files | Size      | Largest file |
| --------------------------------- | ----- | --------- | ------------ |
| `pnpm build`                      | 45    | 196.1 MiB | 16 MiB       |
| `CHEZZ_ENGINE_PACKS=0 pnpm build` | 30    | 6.9 MiB   | 1.8 MiB      |

`pnpm size-guard` fails the build when a file is over 25 MiB (the Cloudflare Pages limit per file).

**Strong engine files.** `pnpm build` also writes `apps/web/dist/engine-pack/`: two flavours of the full Stockfish network, 6
chunks each (16 MiB, the last one smaller), plus `engine-packs.json`, 189 MiB in all. A visitor downloads one flavour, and
only after pressing Download in Settings. If a host cannot take that much output, build with `CHEZZ_ENGINE_PACKS=0`:
Settings then says that this site does not offer the strong engine.

Chunk names contain the first 10 hex digits of the WASM's SHA-256 (`stockfish-19.<hash>.wasm.001`), so they are cached for
a year as immutable (`vercel.json`, `_headers`, `deploy/nginx/nginx.conf`) and a new Stockfish release gets new names.
`engine-packs.json` is `no-cache`. nginx adds the long `Cache-Control` only to successful responses, so a missing chunk is
never cached.

## Host limits

Checked against the vendors' documentation on 2026-12-15.

- **Cloudflare Pages:** 25 MiB per file and 20,000 files per site on the free plan; at most 100 rules in `_headers`. This
  build has 45 files, a 16 MiB largest file and 7 header rules, so it fits. No total size limit is documented.
- **Vercel:** the documented limit for static files uploaded with the CLI is 100 MB on Hobby and 1 GB on Pro. A Git
  deployment builds on Vercel, so the 196 MiB of output is not uploaded from your machine, but Vercel does not state
  whether that limit also applies to build output. If a Hobby deployment is refused, deploy with
  `CHEZZ_ENGINE_PACKS=0` or move to Pro.

## What has been validated

- nginx: `nginx -t` and live requests against the production build (nginx 1.24): headers on every route, immutable
  caching only on successful `/assets/` and `/engine-pack/` responses, `no-cache` on the page, `sw.js`, the manifest and
  `engine-packs.json`, the fallback to `index.html`, gzip.
- Caddy: `caddy validate` on `deploy/Caddyfile` (Caddy 2.11.9).
- The single-file build and the size guard, in CI and in the browser tests.
- Cloudflare Pages, local runtime (`wrangler pages dev`, 4.170.0): headers on the page, `sw.js`, assets and
  `engine-packs.json`; a missing asset or engine chunk answers 404 with `no-store`. This relies on `public/404.html`:
  without it Pages answers any unknown path with the app's page, and the one-year cache rules would apply to it.
- The Docker build stage, replayed step by step on a clean copy of the repository (no Docker daemon).
- Not validated: the Docker image itself, and real Vercel and Cloudflare deployments. Do the checks below on the first
  real deployment of each.

## Checklist for a first deployment

1. Open the site and run `crossOriginIsolated` in the console: it must be `true`.
2. In the network panel, check that the page, an asset, `sw.js` and `engine-packs.json` carry the headers from the table
   above (`Cache-Control` and the two cross-origin policies).
3. Reload once, then go offline and reload again: the app must start.
4. Settings, Engine: Download the strong engine, wait for it to finish, then open a game and check that the engine name
   changes. (Skip this on a build made with `CHEZZ_ENGINE_PACKS=0`.)
5. Install the PWA from the browser menu.
6. Deploy a second time and check that the open app offers the update and keeps the saved games.
