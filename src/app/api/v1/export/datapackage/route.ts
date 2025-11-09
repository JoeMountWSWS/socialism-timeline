import JSZip from 'jszip'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { GET as jsonldGET } from '@/app/api/v1/export/jsonld/route'
import { GET as csvGET } from '@/app/api/v1/export/events.csv/route'
import { GET as csvwGET } from '@/app/api/v1/export/csvw/route'

export async function GET() {
  const zip = new JSZip()

  // Generate assets from existing endpoints
  const jsonldResp = await jsonldGET()
  const jsonldText = await jsonldResp.text()

  const csvResp = await csvGET()
  const csvText = await csvResp.text()

  const csvwResp = await csvwGET()
  const csvwText = await csvwResp.text()

  const datapackage = {
    profile: 'data-package',
    name: 'workers-history-timeline',
    title: "Workers' History Dataset",
    description: 'Events, entities, sources, and tags for the workers\' movements and Marxist/socialist history timeline.',
    licenses: [
      { name: 'CC-BY-4.0', title: 'Creative Commons Attribution 4.0', path: 'https://creativecommons.org/licenses/by/4.0/' }
    ],
    resources: [
      {
        name: 'events.csv',
        path: 'events.csv',
        mediatype: 'text/csv',
        encoding: 'utf-8',
        profile: 'tabular-data-resource',
        schema: {
          fields: [
            { name: 'id', type: 'string' },
            { name: 'title', type: 'string' },
            { name: 'startDate', type: 'date' },
            { name: 'endDate', type: 'date' },
            { name: 'type', type: 'string' },
            { name: 'location', type: 'string' },
            { name: 'tags', type: 'string' },
            { name: 'entities', type: 'string' },
            { name: 'sources', type: 'string' }
          ]
        },
        dialect: { delimiter: ',', quoteChar: '"' }
      },
      {
        name: 'events.csv-metadata.json',
        path: 'events.csv-metadata.json',
        mediatype: 'application/csvm+json'
      },
      {
        name: 'graph.jsonld',
        path: 'graph.jsonld',
        mediatype: 'application/ld+json'
      },
      {
        name: 'context.jsonld',
        path: 'context.jsonld',
        mediatype: 'application/ld+json'
      }
    ]
  }

  zip.file('events.csv', csvText)
  zip.file('events.csv-metadata.json', csvwText)
  zip.file('graph.jsonld', jsonldText)
  const ctxPath = path.join(process.cwd(), 'public', 'context.jsonld')
  const ctx = await fs.readFile(ctxPath, 'utf-8').catch(() => '{}')
  zip.file('context.jsonld', ctx)
  zip.file('datapackage.json', JSON.stringify(datapackage, null, 2))

  const buf = await zip.generateAsync({ type: 'nodebuffer' })
  return new Response(buf, { headers: { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="workers-history-datapackage.zip"' } })
}
