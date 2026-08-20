# Deploying Qlues to Vercel

The project is pre-configured (`vercel.json`) — Vercel needs zero manual setup.

## Option A — Git (recommended)
1. Push this repository to GitHub / GitLab / Bitbucket.
2. In [vercel.com/new](https://vercel.com/new), click **Import Project** and pick the repo.
3. Vercel auto-detects **Vite**: Build `npm run build`, Output `dist`. Click **Deploy**.
4. Done — you get `https://qlues-*.vercel.app`. Every push to `main` redeploys automatically.

## Option B — CLI
```bash
npm i -g vercel
vercel          # first deploy (accept defaults; it reads vercel.json)
vercel --prod   # promote to production
```

## Notes
- **SPA rewrite** — any path falls back to `index.html`, so deep links never 404.
- **Caching** — hashed `/assets/*` are immutable for a year; `index.html` is always fresh.
- **Workers** — Monaco's worker is an in-memory Blob; no extra Vercel config needed.
- **WASM shell** — loads from jsDelivr at runtime and degrades to the built-in QSH shell
  if the CDN is unreachable, so the terminal works on any deployment, anywhere.
- All workspace data persists in each visitor's browser (localStorage) — no backend required.
