Interoperable metadata strategy

Standards
- JSON-LD + Schema.org: canonical machine-readable format for events, entities (people, orgs), places, sources
- SKOS: for controlled vocabularies of topic tags and hierarchies
- PROV-O + Dublin Core Terms: provenance of records and licensing
- CSVW (planned): CSV export accompanied by JSON-LD metadata
- Frictionless Data Package (planned): dataset packaging with datapackage.json

Identifiers
- Deterministic URIs minted per node: `urn:wh:event:<id>`, `urn:wh:entity:<id>`, `urn:wh:tag:<slug>`
- External IDs via `schema:sameAs` where available (Wikidata, VIAF, ISNI, ORCID, DOI, Geonames)

JSON-LD context
- Served at `/context.jsonld` and used by `/api/v1/export/jsonld`
- Maps fields to Schema.org / SKOS / DCTERMS / PROV-O, with a small `wh:` namespace for zoom/importance

Exports
- JSON-LD graph: `/api/v1/export/jsonld` (includes Events, Entities, Sources, Tags)
- CSV (flat): `/api/v1/export/events.csv`
- Future: Turtle/N-Quads, CSVW metadata, Data Package zip

Provenance
- Each Event will include `prov:wasDerivedFrom` URLs of the original WSWS/SEP sources
- Record timestamps: `dcterms:created`, `dcterms:modified`
- Dataset license in top-level Data Package (recommended: CC BY 4.0 or CC0 for pure factual metadata)

Tag taxonomy
- SKOS Concept Scheme: top-level families (Marxism, Trotskyism, Revolutions, Publications, Regions)
- Use `skos:broader`/`skos:narrower` to structure the hierarchy

Mapping summary (examples)
- Event → `schema:Event` with `name`, `description`, `startDate`, `endDate`, `location`, `about` (tags), `participant` (entities)
- Person → `schema:Person` (`name`, `sameAs`)
- Organization → `schema:Organization` (`name`, `sameAs`)
- Source → `schema:CreativeWork` (`name`, `url`, `datePublished`, `isPartOf`)
- Place → `schema:Place` with optional `schema:GeoCoordinates`

Ingestion guidance
- Parse sources → normalize into canonical records (Events, Entities, Sources)
- Reconcile names to external IDs (Wikidata etc.) via OpenRefine or custom reconciliation
- Emit JSON-LD framed to the context; keep CSV mirrors for spreadsheet users
