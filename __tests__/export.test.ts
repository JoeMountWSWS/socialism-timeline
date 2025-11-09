import { describe, it, expect, afterAll } from 'bun:test'
import { createServer, IncomingMessage, ServerResponse } from 'http'
import request from 'supertest'

import { GET as jsonldGET } from '@/app/api/v1/export/jsonld/route'
import { GET as csvGET } from '@/app/api/v1/export/events.csv/route'

function send(res: ServerResponse, r: Response) {
  res.statusCode = r.status
  r.headers.forEach((v, k) => res.setHeader(k, v))
  return r.arrayBuffer().then((ab) => res.end(Buffer.from(ab)))
}

function server() {
  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = `http://localhost${req.url}`
    try {
      if (req.url?.startsWith('/api/v1/export/jsonld')) return send(res, await jsonldGET())
      if (req.url?.startsWith('/api/v1/export/events.csv')) return send(res, await csvGET())
      res.statusCode = 404; res.end('no')
    } catch (e: any) {
      res.statusCode = 500; res.end(e?.message || 'err')
    }
  })
}

describe('Export endpoints', () => {
  const s = server()
  afterAll((done) => s.close(done))

  it('returns JSON-LD graph', async () => {
    const res = await request(s).get('/api/v1/export/jsonld').expect(200)
    expect(res.headers['content-type']).toContain('application/ld+json')
    expect(res.body).toHaveProperty('@graph')
    expect(Array.isArray(res.body['@graph'])).toBe(true)
  })

  it('returns CSV of events', async () => {
    const res = await request(s).get('/api/v1/export/events.csv').expect(200)
    expect(res.headers['content-type']).toContain('text/csv')
    expect(typeof res.text).toBe('string')
    expect(res.text.split('\n').length).toBeGreaterThan(1)
  })
})
