import { describe, it, expect, afterAll } from 'bun:test'
import { createServer, IncomingMessage, ServerResponse } from 'http'
import request from 'supertest'

import { GET as csvwGET } from '@/app/api/v1/export/csvw/route'
import { GET as dpGET } from '@/app/api/v1/export/datapackage/route'

function send(res: ServerResponse, r: Response) {
  res.statusCode = r.status
  r.headers.forEach((v, k) => res.setHeader(k, v))
  return r.arrayBuffer().then((ab) => res.end(Buffer.from(ab)))
}

function server() {
  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = req.url || '/'
    if (url.startsWith('/api/v1/export/csvw')) return send(res, await csvwGET())
    if (url.startsWith('/api/v1/export/datapackage')) return send(res, await dpGET())
    res.statusCode = 404; res.end('no')
  })
}

describe('CSVW & Data Package', () => {
  const s = server()
  afterAll((done) => s.close(done))

  it('serves CSVW metadata JSON', async () => {
    const res = await request(s).get('/api/v1/export/csvw').expect(200)
    expect(res.headers['content-type']).toContain('application/csvm+json')
    expect(res.body).toHaveProperty('tableSchema')
    expect(res.body.tableSchema.columns.length).toBeGreaterThan(5)
  })

  it('serves datapackage zip', async () => {
    const res = await request(s).get('/api/v1/export/datapackage').expect(200)
    expect(res.headers['content-type']).toContain('application/zip')
    expect(Number(res.headers['content-length'] || 0)).toBeGreaterThan(200)
  })
})
