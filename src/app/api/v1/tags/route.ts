import data from '@/data/tags.json'

export async function GET() {
  return Response.json(data)
}
