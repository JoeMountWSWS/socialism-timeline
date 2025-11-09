import eventsData from '@/data/events.json'
import entitiesData from '@/data/entities.json'
import sourcesData from '@/data/sources.json'

type Event = typeof eventsData[number]

function parseDate(s?: string | null) {
  if (!s) return null
  const t = Date.parse(s)
  return Number.isNaN(t) ? null : new Date(t)
}

function withinRange(ev: Event, from?: Date | null, to?: Date | null) {
  const start = parseDate(ev.startDate)
  const end = parseDate(ev.endDate) ?? start
  if (!start) return false
  if (from && (end ? end < from : start < from)) return false
  if (to && start > to) return false
  return true
}

function matchesQuery(ev: Event, q?: string | null) {
  if (!q) return true
  const hay = `${ev.title} ${ev.summary || ''}`.toLowerCase()
  return hay.includes(q.toLowerCase())
}

function matchArrayFilter(values: string[] | undefined, filter?: string[] | null) {
  if (!filter || filter.length === 0) return true
  const set = new Set(values || [])
  return filter.some((v) => set.has(v))
}

export async function GET(req: Request) {
  const url = new URL(req.url)
  const from = url.searchParams.get('from')
  const to = url.searchParams.get('to')
  const zoom = url.searchParams.get('zoom')
  const q = url.searchParams.get('q')
  const types = url.searchParams.getAll('types')
  const tags = url.searchParams.getAll('tags')
  const entities = url.searchParams.getAll('entities')
  const include = url.searchParams.getAll('include')
  const page = Math.max(Number.parseInt(url.searchParams.get('page') || '1', 10), 1)
  const pageSize = Math.min(Math.max(Number.parseInt(url.searchParams.get('pageSize') || '50', 10), 1), 100)

  let items = eventsData.slice()

  const fromD = parseDate(from || undefined)
  const toD = parseDate(to || undefined)
  items = items.filter((ev) => withinRange(ev, fromD, toD))

  if (zoom !== null && zoom !== undefined && zoom !== '') {
    const z = Number(zoom)
    if (!Number.isNaN(z)) {
      items = items.filter((ev) => (ev.minZoom ?? 0) <= z && (ev.maxZoom ?? 5) >= z)
    }
  }
  if (types.length > 0) {
    items = items.filter((ev) => matchArrayFilter([ev.type], types))
  }
  if (tags.length > 0) {
    items = items.filter((ev) => matchArrayFilter(ev.tags, tags))
  }
  if (entities.length > 0) {
    items = items.filter((ev) => matchArrayFilter(ev.entities?.map((e) => e.id) || [], entities))
  }
  if (q) {
    items = items.filter((ev) => matchesQuery(ev, q))
  }

  // Sort by startDate ascending
  items.sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate))

  const total = items.length
  const start = (page - 1) * pageSize
  const end = start + pageSize
  type AugEvent = Event & { _embedded?: Record<string, unknown> }
  let pageItems: AugEvent[] = items.slice(start, end) as AugEvent[]

  if (include.includes('entities')) {
    const entityMap = new Map(entitiesData.map((e) => [e.id, e]))
    pageItems = pageItems.map((ev) => ({
      ...ev,
      _embedded: {
        ...(ev.entities?.length
          ? { entities: ev.entities.map((ref) => entityMap.get(ref.id)).filter(Boolean) }
          : {}),
      },
    }))
  }
  if (include.includes('sources')) {
    const sourceMap = new Map(sourcesData.map((s) => [s.id, s]))
    pageItems = pageItems.map((ev) => ({
      ...ev,
      _embedded: {
        ...(ev._embedded || {}),
        ...(ev.sources?.length
          ? { sources: ev.sources.map((id: string) => sourceMap.get(id)).filter(Boolean) }
          : {}),
      },
    }))
  }

  return Response.json({ total, page, pageSize, items: pageItems })
}
