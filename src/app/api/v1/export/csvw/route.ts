const BASE = process.env.DATA_BASE_URI || 'urn:wh'

export async function GET() {
  const metadata = {
    '@context': 'http://www.w3.org/ns/csvw',
    url: '/api/v1/export/events.csv',
    tableSchema: {
      aboutUrl: `${BASE}:event:{id}`,
      columns: [
        { name: 'id', titles: 'id', datatype: 'string' },
        { name: 'title', titles: 'title', datatype: 'string', propertyUrl: 'https://schema.org/name' },
        { name: 'startDate', titles: 'startDate', datatype: { base: 'date' }, propertyUrl: 'https://schema.org/startDate' },
        { name: 'endDate', titles: 'endDate', datatype: { base: 'date' }, propertyUrl: 'https://schema.org/endDate' },
        { name: 'type', titles: 'type', datatype: 'string', propertyUrl: 'https://schema.org/additionalType' },
        { name: 'location', titles: 'location', datatype: 'string', propertyUrl: 'https://schema.org/location' },
        { name: 'tags', titles: 'tags', datatype: 'string', propertyUrl: 'https://schema.org/about', separator: '|' },
        { name: 'entities', titles: 'entities', datatype: 'string', propertyUrl: 'https://schema.org/participant', separator: '|' },
        { name: 'sources', titles: 'sources', datatype: 'string', propertyUrl: 'http://purl.org/dc/terms/source', separator: '|' }
      ]
    },
    dialect: { delimiter: ',', quoteChar: '"' },
    notes: 'CSVW metadata for Workers\' History events export.'
  }
  return new Response(JSON.stringify(metadata, null, 2), { headers: { 'content-type': 'application/csvm+json' } })
}
