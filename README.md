# SPPyntex CyberWatch

Global Cyber Fraud Intelligence & Awareness Platform — **Discover. Understand. Prevent.**

Built by **SPPyntex** · Developed by **Safal Panta** (Founder, SPPyntex | Cybersecurity Student).

> Independent project disclaimer: SPPyntex CyberWatch is not a government agency, law enforcement service, or official partner of any cited organization unless explicitly verified.

## What Works
- **Public Research Platform (no account required):**
  - **Overview** dashboard backed by live PostgreSQL counts (clickable drill-downs, Records by Year, Records by Category, Recent Alerts, Featured Nepal Reports, honest 100k target gap bar).
  - **Global Case Archive** with server-side pagination, full-text search, multi-facet filters (country, year, category, source, record type, claim status), sorting, reset, and shareable deep links (`/archive?...`, `/cases/:recordId`).
  - **Nepal Section** with verified public advisories, category breakdown, and official reporting resources (`1247`, `16600141516`, `100`).
  - **Awareness Feed** with Nepal / International / All Regions filters, editorial summary vs. source distinction, and last-checked dates.
  - **Global Fraud Map** interactive choropleth map powered by `d3-geo` and local `world-atlas` TopoJSON with clickable country archive links.
  - **Statistics & Trends** strictly separating archived records from official annual aggregate complaint reports (FBI IC3 2024, FTC Consumer Sentinel 2024, ACCC Scamwatch 2024, SPF 2024).
  - **Safety Guides** searchable by keyword and audience.
  - **Sources & Methodology** source registry with reuse terms, attribution requirements, record-group separation (A/B/C/D), and private correction/removal request submission.
  - **About SPPyntex CyberWatch** featuring the transparent official logo, studio-edited founder portrait, independence statement, and official links.
- **Private Administrator Workspace (Google Sign-In + server-side role verification):**
  - Full record management: create, **edit**, review (`approved`, `pending_review`, `needs_info`, `rejected`, `draft`) with dated corrections, and **delete** with inline two-step confirmation.
  - Manual case/advisory entry with SHA-256 deduplication.
  - On-demand permitted RSS/Atom feed importer (e.g., US FTC consumer protection feed) with allowlist-checked redirect handling, **dry-run preview**, and private review-queue gating. Note: some agency RSS endpoints (including `ftc.gov`) may return HTTP `403`/`404` depending on hosting network or firewall rules; when blocked, use the CSV/JSON batch importer.
  - Validated structured **CSV and JSON batch importer** (paste or file upload) with dry-run preview and duplicate handling.
  - Source registry manager, private corrections/removal queue (rate-limited public submissions), immutable audit history, and safe CSV export.

## Environment Variables & Config Files
See `.env.example` (never commit real credentials):
- **Database (choose one option):**
  - `DATABASE_URL` (or `POSTGRES_URL`) — **Recommended for Vercel** with a publicly reachable TLS-enabled PostgreSQL database (e.g., Neon, Supabase, Railway, or Cloud SQL Public IP with SSL).
  - `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` (plus optional `SQL_PORT`, `SQL_SSL`) — discrete connection parameters (used automatically by Cloud SQL / standalone Node deployments).
- `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` — schema migration parameters (development/migrations only).
- `PORT` — HTTP server port for standalone Node/Cloud Run mode (defaults to `3000`).
- `NODE_ENV` — set to `production` when running `npm start` in standalone Node/Cloud Run mode.
- `ADMIN_EMAILS` — optional comma-separated authorized administrator emails (in addition to `safalpanta916@gmail.com`).
- `firebase-applet-config.json` — required in the project root for client Google Sign-In.
- `FIREBASE_PROJECT_ID` / `FIREBASE_SERVICE_ACCOUNT_JSON` — optional server-side Firebase Admin variables (public archive routes continue working even if omitted; required only for `/api/auth/me` and `/api/admin/*`).

## Database Migrations & Seeding
```bash
# Push schema via Drizzle Kit
npx drizzle-kit push --config=src/db/drizzle.config.ts

# Apply PostgreSQL full-text search GIN index for /api/cases search & relevance ranking
psql "$DATABASE_URL" -f src/db/migrations/0001_fts_index.sql

# Seed legitimately sourced official agencies, advisories, aggregate stats, and safety guides
npx tsx scripts/seed.ts
```

## Isolated 100,000-Record Benchmark (Test Environment Only)
Public archive API queries strictly filter `WHERE is_published = true AND is_synthetic_test = false`. To benchmark indexed query performance in an isolated staging/test database only:
```bash
ALLOW_SYNTHETIC_BENCHMARK=true npx tsx scripts/synthetic-benchmark.ts --count=100000
ALLOW_SYNTHETIC_BENCHMARK=true npx tsx scripts/synthetic-benchmark.ts --cleanup
```

## Scheduled Collection
Feed imports in the Admin workspace run **on demand**. For automated recurring collection in production, configure an external scheduler (such as Google Cloud Scheduler) to invoke an authenticated import job or run a scheduled Cloud Run job against your allowlisted sources.

## Tests, Running & Deployment
```bash
npm test         # Run unit tests (Node test runner + tsx)
npm run dev      # Development (Express + Vite middleware on port 3000)
npm run build    # Production frontend build into dist/
NODE_ENV=production npm start  # Standalone Node/Cloud Run server serving API + dist/
```
- **Vercel Deployment:** Configured via `vercel.json` and `api/index.ts`. All `/api/*` requests route to the shared Express app (`src/server/app.ts`) as a Vercel Serverless Function, while static frontend assets and SPA routes are served from `dist/`. Make sure `DATABASE_URL` (pointing to a PostgreSQL database reachable from Vercel with schema pushed and seeded) is configured in **Vercel Project Settings → Environment Variables**, then redeploy.
- **Standalone Node / Cloud Run Deployment:** Run with Cloud SQL PostgreSQL attached, `NODE_ENV=production`, and `firebase-applet-config.json` present.

## Official Links
- Founder: Safal Panta — [LinkedIn](https://www.linkedin.com/in/safal-panta-a69958415/) · [GitHub](https://github.com/safalpanta916-crypto)
- SPPyntex: [sppyntex.vercel.app](https://sppyntex.vercel.app/) · [sppy.lovable.app](https://sppy.lovable.app/) · [sppyntex.netlify.app](https://sppyntex.netlify.app/) · [sppyntexsecurity.netlify.app](https://sppyntexsecurity.netlify.app/)
