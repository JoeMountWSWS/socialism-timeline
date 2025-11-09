Deployment (GitHub + Vercel)

Overview
- CI runs tests, lint, and typecheck on every PR/push
- Pushes to main deploy to Vercel (Preview on feature branches; Prod on main)
- Creating a tag v* publishes a GitHub Release and attaches a dataset ZIP (Data Package)

Prerequisites
1) Create a Vercel Project (framework: Next.js)
2) Obtain these secrets and add them to the GitHub repo Settings → Secrets → Actions:
   - VERCEL_TOKEN
   - VERCEL_ORG_ID
   - VERCEL_PROJECT_ID
3) (Optional) CouchDB ingestion secrets for the manual ingest workflow:
   - COUCH_URL, COUCH_DB, COUCH_USER, COUCH_PASS

What the workflows do
- .github/workflows/ci.yml
  * CI job: bun install, bun test, bun run lint
  * Deploy job: uses amondnet/vercel-action with --prod for main branch
- .github/workflows/release.yml
  * On tag push v*: build a Frictionless Data Package with JSON‑LD, CSV, CSVW
  * Publish GitHub Release attaching dist/workers-history-datapackage.zip

Local commands
- bun install
- bun test
- bun run lint
- bun run build:datapackage (writes dist/workers-history-datapackage.zip)

Hosting choice
- Because the app uses API routes (dynamic), host frontend + API together on Vercel
- GitHub Pages is not suitable for API routes

Manual CouchDB ingestion (optional)
- Run the `Ingest CouchDB (Manual)` workflow and provide a limit (default 1000) if needed.
- Make sure repository secrets for CouchDB are set.
- The job uploads the `dist/ingest/couchdb` artifact with `events.csv`, `events.jsonld`, `sources.jsonld`, and a `raw.jsonl` dump.
