import events from '@/data/events.json'

export async function GET() {
  const header = ['id','title','startDate','endDate','type','location','tags','entities','sources']
  const rows = events.map((e) => [
    e.id,
    `"${e.title?.replaceAll('"', '""') || ''}"`,
    e.startDate || '',
    e.endDate || '',
    e.type || '',
    e.location || '',
    (e.tags || []).join('|'),
    (e.entities || []).map((r) => r.id).join('|'),
    (e.sources || []).join('|'),
  ].join(','))
  const csv = [header.join(','), ...rows].join('\n')
  return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8' } })
}
