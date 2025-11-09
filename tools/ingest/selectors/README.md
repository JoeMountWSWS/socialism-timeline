Example Mango selector files

Usage with CLI:

  bun run ingest:couchdb-select \
    --url $COUCH_URL \
    --db $COUCH_DB \
    --user $COUCH_USER \
    --pass $COUCH_PASS \
    --selector-file tools/ingest/selectors/example.json \
    --batch 500 --max 5000 --out dist/ingest/couchdb-select

The JSON can be either a full _find body (with selector/use_index/sort/etc.) or just a selector object.

Included examples
- chronology-index.json → exact: /en/special/pages/chronology.html
- foundations-us-index.json → exact: /en/special/library/foundations-us/00.html
- library-index.json → exact: /en/special/pages/library.html
- summer-school-2023-index.json → exact: /en/special/pages/sep-2023-summer-school.html
- summer-school-2025-index.json → exact: /en/special/pages/sep-2025-summer-school.html
- foundations-us-subtree.json → prefix: ^/en/special/library/foundations-us/
- library-subtree.json → prefix: ^/en/special/library/
- summer-school-2023-subtree.json → prefix: ^/en/special/pages/sep-2023-summer-school
- summer-school-2025-subtree.json → prefix: ^/en/special/pages/sep-2025-summer-school
- featured-indexes.json → OR-match for the five provided index pages

Tip: Add "use_index" if you have a JSON index on "path" to speed the query:

{
  "use_index": ["design_doc_name", "path-index"],
  "selector": { "path": { "$regex": "^/en/special/library/" } }
}

