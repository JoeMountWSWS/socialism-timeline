Ingestion architecture (decoupled)

Goals
- Keep scraping/harvesting independent of the web app
- Normalize raw content to a canonical event/entity/source model
- Export to open formats (JSON-LD, CSV, CSVW, Frictionless Data Package)

Layers
1) Source adapters (pull data)
   - wsws-html: fetch and parse HTML pages from WSWS/SEP
   - wsws-couchdb: read from CouchDB (if access is available)
   - manual: CSV/JSON uploads

2) Normalization & reconciliation
   - Map raw records to canonical Event/Entity/Source
   - Resolve names to external identifiers (Wikidata, VIAF/ISNI, etc.) and record `sameAs`
   - Attach provenance: `prov:wasDerivedFrom`, `dcterms:source`, timestamps

3) Exporters
   - JSON-LD graph framed to `/context.jsonld`
   - Tabular CSV + CSVW metadata (and later, datapackage zip)

CLI usage (current prototype)
- Run: `bun run ingest scrape-links --url <URL> --out dist/ingest`
- Output: `dist/ingest/events.csv`, `dist/ingest/sources.jsonld`, `dist/ingest/events.jsonld`
  (The event output is a skeleton mapping link titles to events and citing the link as a source.)

Integration
- The CLI is intentionally minimal and decoupled; add adapters under `tools/ingest` to support CouchDB or Scrapy outputs
- Feed normalized JSON into the exporters to produce the same JSON-LD/CSV/CSVW outputs as the app

Packaging for sharing
Using CouchDB as a primary source
- Command (local):
  - `bun run ingest:couchdb --url $COUCH_URL --db $COUCH_DB --user $COUCH_USER --pass $COUCH_PASS --limit 2000 --out dist/ingest/couchdb`
- The command fetches documents via `/_all_docs?include_docs=true` and normalizes to:
  - `events.csv`, `sources.jsonld`, `events.jsonld`, plus a `raw.jsonl` dump for auditing
- Field mapping is heuristic and conservative: `title`/`headline`, `date`/`datePublished`/`published_at`, `url`/`canonical_url`/`permalink`.
  Extend `normalizeDoc()` in `tools/ingest/cli.ts` for richer mapping as you learn the Couch schema.

GitHub Action for CouchDB ingest
- Workflow: `.github/workflows/ingest-couchdb.yml`
- Trigger manually (workflow_dispatch) and supply repository secrets:
  - `COUCH_URL`, `COUCH_DB`, `COUCH_USER`, `COUCH_PASS`
- The job uploads the normalized outputs as an artifact; optionally wire it into the release job if you want releases generated from CouchDB snapshots.

Selecting subsets with Mango (_find)
- Use the selector-based command to avoid scanning the full DB:
  - `bun run ingest:couchdb-select --url $COUCH_URL --db $COUCH_DB --user $COUCH_USER --pass $COUCH_PASS --selector-file tools/ingest/selectors/examples/wsws-chronology-path.json --batch 500 --max 5000 --out dist/ingest/couchdb-select`
- The selector file can be:
  - A full _find body, e.g. `{ "selector": { ... }, "use_index": ["design", "by_url"], "sort": [{"date": "desc"}] }`
  - Or just a selector object `{ "url": { "$regex": "..." } }` (the CLI wraps it)
- Pagination is handled via bookmarks; `--batch` controls per-request limit; `--max` caps total docs fetched.

- The web app serves standardized exports and a ZIP bundle:
  - `/api/v1/export/jsonld` (all nodes)
  - `/api/v1/export/events.csv`
  - `/api/v1/export/csvw` (CSV on the Web metadata)
  - `/api/v1/export/datapackage` (zip: JSON-LD, CSV, CSVW, datapackage.json, context.jsonld)
