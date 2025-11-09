#!/usr/bin/env bun
/*
  Simple, decoupled ingestion CLI.
  Commands:
    - scrape-links --url <URL> --out <dir>
      Fetches an HTML page, extracts anchors, emits sources.jsonld and events.csv skeletons.
    - couchdb --url <COUCH_URL> --db <DB> [--user <USER>] [--pass <PASS>] [--limit 1000] [--out <dir>]
      Reads documents from CouchDB and normalizes to sources.jsonld / events.csv / events.jsonld
    - couchdb-select --url <COUCH_URL> --db <DB> --selector-file <FILE> [--user <USER>] [--pass <PASS>] [--batch 500] [--max 5000] [--out <dir>]
      Uses a CouchDB Mango selector (from file) to fetch only a subset (pagination via bookmarks).
*/

import * as cheerio from 'cheerio'
import { promises as fs } from 'node:fs'
import path from 'node:path'

type Source = { id: string; title: string; url: string; date?: string; publication?: string }
type EventRow = { id: string; title: string; startDate?: string; endDate?: string; type?: string; location?: string; tags?: string[]; entities?: string[]; sources?: string[] }
type Entity = { id: string; type: 'Person' | 'Organization'; name: string; sameAs?: string[] }

const BASE = process.env.DATA_BASE_URI || 'urn:wh'

function slug(s: string) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) }
function srcId(url: string) { return `${BASE}:source:${slug(url)}` }
function evIdFromTitle(title: string) { return `${BASE}:event:${slug(title)}` }
function personId(name: string) { return `${BASE}:person:${slug(name)}` }

async function ensureDir(dir: string) { await fs.mkdir(dir, { recursive: true }) }

async function writeJson(file: string, obj: unknown) { await fs.writeFile(file, JSON.stringify(obj, null, 2) + '\n', 'utf-8') }

function toJSONLD(sources: Source[], events?: EventRow[], entities?: Entity[]) {
  const graph: any[] = []
  for (const s of sources) {
    graph.push({ id: srcId(s.url), type: 'CreativeWork', name: s.title, url: s.url, ...(s.date ? { datePublished: s.date } : {}), ...(s.publication ? { isPartOf: s.publication } : {}) })
  }
  if (entities?.length) {
    for (const e of entities) {
      graph.push({ id: e.id, type: e.type, name: e.name, ...(e.sameAs?.length ? { sameAs: e.sameAs } : {}) })
    }
  }
  if (events) {
    for (const e of events) {
      graph.push({ id: e.id, type: 'Event', name: e.title, ...(e.startDate ? { startDate: e.startDate } : {}), ...(e.endDate ? { endDate: e.endDate } : {}), ...(e.sources?.length ? { source: e.sources!.map((u) => srcId(u)) } : {}), ...(e.entities?.length ? { participant: e.entities } : {}), ...(e.tags?.length ? { about: e.tags } : {}) })
    }
  }
  return { '@context': path.posix.join('/', 'context.jsonld'), '@graph': graph }
}

function toCSV(rows: EventRow[]): string {
  const header = ['id','title','startDate','endDate','type','location','tags','entities','sources']
  const lines = rows.map((r) => [
    r.id,
    `"${(r.title || '').replaceAll('"', '""')}"`,
    r.startDate || '',
    r.endDate || '',
    r.type || '',
    r.location || '',
    (r.tags || []).join('|'),
    (r.entities || []).join('|'),
    (r.sources || []).join('|'),
  ].join(','))
  return [header.join(','), ...lines].join('\n') + '\n'
}

async function scrapeLinks(url: string): Promise<Source[]> {
  const html = await fetch(url).then((r) => r.text())
  const $ = cheerio.load(html)
  const items = new Map<string, Source>()
  $('a[href]').each((_, a) => {
    const href = $(a).attr('href') || ''
    const title = ($(a).text() || '').trim()
    if (!href || !title) return
    const abs = new URL(href, url).toString()
    if (items.has(abs)) return
    items.set(abs, { id: srcId(abs), title, url: abs })
  })
  return Array.from(items.values())
}

async function cmdScrapeLinks(args: Record<string, string>) {
  const url = args.url || args.u
  const out = args.out || 'dist/ingest'
  if (!url) {
    console.error('Usage: bun run ingest scrape-links --url <URL> [--out dir]')
    process.exit(1)
  }
  await ensureDir(out)
  const sources = await scrapeLinks(url)
  const events: EventRow[] = sources.map((s) => ({ id: evIdFromTitle(s.title), title: s.title, sources: [s.url] }))
  await fs.writeFile(path.join(out, 'events.csv'), toCSV(events), 'utf-8')
  await writeJson(path.join(out, 'sources.jsonld'), toJSONLD(sources))
  await writeJson(path.join(out, 'events.jsonld'), toJSONLD([], events))
  console.log(`Wrote ${sources.length} sources and ${events.length} event skeletons to ${out}`)
}

// ---------- CouchDB adapter ----------
function get(obj: any, path: string): any {
  return path.split('.').reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), obj)
}
function pick(obj: any, paths: string[]): any {
  for (const p of paths) { const v = get(obj, p); if (v !== undefined && v !== null && v !== '') return v }
  return undefined
}

async function fetchAllDocs(baseUrl: string, db: string, auth?: { user?: string; pass?: string }, limit = 1000) {
  const url = new URL(`${baseUrl.replace(/\/$/, '')}/${encodeURIComponent(db)}/_all_docs`)
  url.searchParams.set('include_docs', 'true')
  url.searchParams.set('limit', String(limit))
  const headers: Record<string, string> = {}
  if (auth?.user && auth?.pass) headers['Authorization'] = 'Basic ' + Buffer.from(`${auth.user}:${auth.pass}`).toString('base64')
  const res = await fetch(url, { headers })
  if (!res.ok) throw new Error(`CouchDB _all_docs failed: ${res.status}`)
  const json = await res.json() as { rows: { id: string; doc?: any }[] }
  return json.rows.map((r) => r.doc).filter(Boolean)
}

function toISODateFromEpoch(seconds?: number): string | undefined {
  if (!seconds) return undefined
  const d = new Date(seconds * 1000)
  if (Number.isNaN(d.getTime())) return undefined
  return d.toISOString().slice(0, 10)
}

function normalizeDoc(doc: any, opts?: { canonicalBase?: string }): { source?: Source; event?: EventRow; entities?: Entity[] } {
  const title = pick(doc, ['title', 'headline', 'name', 'seo.title']) || `Document ${doc._id}`
  let url = pick(doc, ['url', 'canonical_url', 'permalink', 'href'])
  const pathField = pick(doc, ['path'])
  if (!url && pathField && typeof pathField === 'string') {
    const base = opts?.canonicalBase || 'https://www.wsws.org'
    url = new URL(pathField, base).toString()
  }
  const dateRaw = pick(doc, ['date', 'datePublished', 'published_at', 'publish_date'])
  const epochPublished = pick(doc, ['firstPublished', 'published', 'created'])
  const date = typeof dateRaw === 'string' ? (dateRaw.slice(0, 10)) : toISODateFromEpoch(typeof epochPublished === 'number' ? epochPublished : undefined)
  const tags: string[] = Array.isArray(doc.keywords) ? doc.keywords.map((t: any) => String(t).toLowerCase().replace(/\s+/g, '-')) : (Array.isArray(doc.tags) ? doc.tags.map((t: any) => String(t).toLowerCase().replace(/\s+/g, '-')) : [])
  const source: Source | undefined = url ? { id: srcId(url), title, url, date, publication: 'World Socialist Web Site' } : undefined

  const entities: Entity[] = []
  if (Array.isArray(doc.authors)) {
    for (const name of doc.authors) {
      const nm = String(name).trim()
      if (!nm) continue
      const id = personId(nm)
      if (!entities.find((e) => e.id === id)) entities.push({ id, type: 'Person', name: nm })
    }
  }
  const event: EventRow = {
    id: evIdFromTitle(`${doc._id}-${title}`),
    title,
    startDate: date,
    type: 'publication',
    tags,
    sources: url ? [url] : [],
    entities: entities.map((e) => e.id)
  }
  return { source, event, entities }
}

async function cmdCouchDB(args: Record<string, string>) {
  const url = args.url || process.env.COUCH_URL
  const db = args.db || process.env.COUCH_DB
  const user = args.user || process.env.COUCH_USER
  const pass = args.pass || process.env.COUCH_PASS
  const out = args.out || 'dist/ingest/couchdb'
  const limit = args.limit ? Number(args.limit) : 1000
  const canonicalBase = args['canonical-base'] || process.env.CANONICAL_BASE_URL
  if (!url || !db) {
    console.error('Usage: bun run ingest couchdb --url <COUCH_URL> --db <DB> [--user <USER>] [--pass <PASS>] [--limit N] [--out dir] [--canonical-base https://www.wsws.org]')
    process.exit(1)
  }
  await ensureDir(out)
  const docs = await fetchAllDocs(url, db, { user, pass }, limit)
  const sources: Source[] = []
  const events: EventRow[] = []
  const entities: Entity[] = []
  for (const doc of docs) {
    const { source, event, entities: ents } = normalizeDoc(doc, { canonicalBase })
    if (source) sources.push(source)
    if (event) events.push(event)
    if (ents?.length) {
      for (const e of ents) { if (!entities.find((x) => x.id === e.id)) entities.push(e) }
    }
  }
  await fs.writeFile(path.join(out, 'events.csv'), toCSV(events), 'utf-8')
  await writeJson(path.join(out, 'sources.jsonld'), toJSONLD(sources))
  await writeJson(path.join(out, 'events.jsonld'), toJSONLD([], events, entities))
  // also keep raw
  await fs.writeFile(path.join(out, 'raw.jsonl'), docs.map((d) => JSON.stringify(d)).join('\n') + '\n', 'utf-8')
  console.log(`CouchDB: normalized ${docs.length} documents → ${events.length} events, ${sources.length} sources, ${entities.length} entities. Output: ${out}`)
}

// Mango selector with bookmark pagination
async function fetchFindDocs(baseUrl: string, db: string, query: any, auth?: { user?: string; pass?: string }, batch = 500, max = 5000) {
  const url = `${baseUrl.replace(/\/$/, '')}/${encodeURIComponent(db)}/_find`
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (auth?.user && auth?.pass) headers['Authorization'] = 'Basic ' + Buffer.from(`${auth.user}:${auth.pass}`).toString('base64')
  const docs: any[] = []
  let bookmark: string | undefined
  while (docs.length < max) {
    const body = JSON.stringify({ ...query, limit: Math.min(batch, max - docs.length), ...(bookmark ? { bookmark } : {}) })
    const res = await fetch(url, { method: 'POST', headers, body })
    if (!res.ok) throw new Error(`CouchDB _find failed: ${res.status}`)
    const json = await res.json() as { docs: any[]; bookmark?: string }
    if (!json.docs || json.docs.length === 0) break
    docs.push(...json.docs)
    if (!json.bookmark || json.docs.length < batch) break
    bookmark = json.bookmark
  }
  return docs
}

async function cmdCouchDBSelect(args: Record<string, string>) {
  const url = args.url || process.env.COUCH_URL
  const db = args.db || process.env.COUCH_DB
  const user = args.user || process.env.COUCH_USER
  const pass = args.pass || process.env.COUCH_PASS
  const out = args.out || 'dist/ingest/couchdb-select'
  const batch = args.batch ? Number(args.batch) : 500
  const max = args.max ? Number(args.max) : 5000
  const canonicalBase = args['canonical-base'] || process.env.CANONICAL_BASE_URL
  const selectorFile = args['selector-file'] || args.selector
  if (!url || !db || !selectorFile) {
    console.error('Usage: bun run ingest couchdb-select --url <COUCH_URL> --db <DB> --selector-file <FILE> [--user <USER>] [--pass <PASS>] [--batch 500] [--max 5000] [--out dir] [--canonical-base https://www.wsws.org]')
    process.exit(1)
  }
  await ensureDir(out)
  const raw = await fs.readFile(selectorFile, 'utf-8')
  let query: any
  try { query = JSON.parse(raw) } catch { console.error('Invalid JSON in selector file'); process.exit(1) }
  if (!query.selector) query = { selector: query }
  const docs = await fetchFindDocs(url, db, query, { user, pass }, batch, max)
  const sources: Source[] = []
  const events: EventRow[] = []
  const entities: Entity[] = []
  for (const doc of docs) {
    const { source, event, entities: ents } = normalizeDoc(doc, { canonicalBase })
    if (source) sources.push(source)
    if (event) events.push(event)
    if (ents?.length) { for (const e of ents) { if (!entities.find((x) => x.id === e.id)) entities.push(e) } }
  }
  await fs.writeFile(path.join(out, 'events.csv'), toCSV(events), 'utf-8')
  await writeJson(path.join(out, 'sources.jsonld'), toJSONLD(sources))
  await writeJson(path.join(out, 'events.jsonld'), toJSONLD([], events, entities))
  await fs.writeFile(path.join(out, 'raw.jsonl'), docs.map((d) => JSON.stringify(d)).join('\n') + '\n', 'utf-8')
  console.log(`CouchDB _find: matched ${docs.length} documents → ${events.length} events, ${sources.length} sources, ${entities.length} entities. Output: ${out}`)
}

async function main() {
  const [, , cmd, ...rest] = process.argv
  const args: Record<string, string> = {}
  for (let i = 0; i < rest.length; i++) { const k = rest[i]; if (k.startsWith('--')) { args[k.substring(2)] = rest[i + 1]; i++ } }
  if (cmd === 'scrape-links') return cmdScrapeLinks(args)
  if (cmd === 'couchdb') return cmdCouchDB(args)
  if (cmd === 'couchdb-select') return cmdCouchDBSelect(args)
  console.error('Unknown command. Supported: scrape-links | couchdb | couchdb-select')
  process.exit(1)
}

main().catch((e) => { console.error(e); process.exit(1) })
