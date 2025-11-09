import events from '@/data/events.json'
import entities from '@/data/entities.json'
import sources from '@/data/sources.json'
import tags from '@/data/tags.json'

const BASE = process.env.DATA_BASE_URI || 'urn:wh'

function evId(id: string) { return `${BASE}:event:${id}` }
function enId(id: string) { return `${BASE}:entity:${id}` }
function srcId(id: string) { return `${BASE}:source:${id}` }
function tagId(slug: string) { return `${BASE}:tag:${slug}` }
function placeId(name: string) { return `${BASE}:place:${encodeURIComponent(name)}` }

export async function GET() {
  const contextUrl = '/context.jsonld'
  type Node = Record<string, unknown>
  const graph: Node[] = []

  // Tags as SKOS concepts
  for (const t of tags) {
    graph.push({
      id: tagId(t.slug),
      type: 'Concept',
      prefLabel: t.label,
      ...(t.parent ? { broader: tagId(t.parent) } : {}),
    })
  }

  // Entities
  for (const e of entities) {
    graph.push({
      id: enId(e.id),
      type: e.type === 'organization' ? 'Organization' : e.type === 'person' ? 'Person' : 'Thing',
      name: e.name,
      description: e.description,
      ...(e.links?.[0]?.url ? { sameAs: e.links.map((l) => l.url) } : {}),
      ...(e.birthDate ? { birthDate: e.birthDate } : {}),
      ...(e.deathDate ? { deathDate: e.deathDate } : {}),
    })
  }

  // Sources
  for (const s of sources) {
    graph.push({
      id: srcId(s.id),
      type: 'CreativeWork',
      name: s.title,
      ...(s.date ? { datePublished: s.date } : {}),
      ...(s.publication ? { isPartOf: s.publication } : {}),
      url: s.url,
    })
  }

  // Events
  for (const e of events) {
    const ev: Node = {
      id: evId(e.id),
      type: 'Event',
      name: e.title,
      description: e.summary,
      startDate: e.startDate,
      ...(e.endDate ? { endDate: e.endDate } : {}),
      ...(e.tags?.length ? { about: e.tags.map((slug) => tagId(slug)) } : {}),
      ...(typeof e.minZoom === 'number' ? { minZoom: e.minZoom } : {}),
      ...(typeof e.maxZoom === 'number' ? { maxZoom: e.maxZoom } : {}),
      ...(typeof e.importance === 'number' ? { importance: e.importance } : {}),
    }
    if (e.location) {
      const place: Node = { id: placeId(e.location), type: 'Place', name: e.location }
      const geo = (e as unknown as { geo?: { lat: number; lon: number } }).geo
      if (geo) {
        const g = geo
        place.geo = { type: 'GeoCoordinates', latitude: g.lat, longitude: g.lon }
      }
      graph.push(place)
      ev.location = place.id
    }
    if (e.entities?.length) {
      ev.participant = e.entities.map((r) => enId(r.id))
    }
    if (e.sources?.length) {
      ev.source = e.sources.map((id) => srcId(id))
      ev.wasDerivedFrom = e.sources.map((id) => sources.find((s) => s.id === id)?.url).filter(Boolean)
    }
    graph.push(ev)
  }

  const body = { '@context': contextUrl, '@graph': graph }
  return new Response(JSON.stringify(body, null, 2), { headers: { 'content-type': 'application/ld+json' } })
}
