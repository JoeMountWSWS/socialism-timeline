import data from '@/data/entities.json'

export async function GET(req: Request) {
  const url = new URL(req.url)
  const types = url.searchParams.getAll('types')
  const q = (url.searchParams.get('q') || '').toLowerCase()

  let items = data.slice()
  if (types.length > 0) items = items.filter((e) => types.includes(e.type as unknown as string))
  if (q) items = items.filter((e) => `${e.name} ${e.aliases?.join(' ') || ''} ${e.description || ''}`.toLowerCase().includes(q))
  return Response.json(items)
}
