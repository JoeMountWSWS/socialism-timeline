import eventsData from '@/data/events.json'
import entitiesData from '@/data/entities.json'
import sourcesData from '@/data/sources.json'

export async function GET(req: Request, ctx: { params: { id: string } }) {
  const id = ctx.params.id
  const ev = eventsData.find((e) => e.id === id)
  if (!ev) {
    return new Response('Not found', { status: 404 })
  }
  const entityMap = new Map(entitiesData.map((e) => [e.id, e]))
  const sourceMap = new Map(sourcesData.map((s) => [s.id, s]))
  const embedded: Record<string, unknown> = {}
  if (ev.entities?.length) embedded.entities = ev.entities.map((r) => entityMap.get(r.id)).filter(Boolean)
  if (ev.sources?.length) embedded.sources = ev.sources.map((id) => sourceMap.get(id)).filter(Boolean)
  return Response.json({ ...ev, _embedded: embedded })
}
