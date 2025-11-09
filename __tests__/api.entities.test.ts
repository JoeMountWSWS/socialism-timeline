import { describe, it, expect, afterAll } from 'bun:test'
import { createServer, IncomingMessage, ServerResponse } from 'http'
import request from 'supertest'

import { GET as entitiesGET } from '@/app/api/v1/entities/route'
import { GET as sourcesGET } from '@/app/api/v1/sources/route'
import { GET as tagsGET } from '@/app/api/v1/tags/route'

function sendFromWebResponse(res: ServerResponse, resp: Response) {
  res.statusCode = resp.status
  resp.headers.forEach((value, key) => res.setHeader(key, value))
  return resp.arrayBuffer().then((ab) => res.end(Buffer.from(ab)))
}

function createTestServer() {
  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const method = req.method || 'GET'
    const url = req.url || '/'
    const fullUrl = `http://localhost${url}`
    try {
      if (method === 'GET' && url.startsWith('/api/v1/entities')) {
        const resp = await entitiesGET(new Request(fullUrl))
        await sendFromWebResponse(res, resp); return
      }
      if (method === 'GET' && url.startsWith('/api/v1/sources')) {
        const resp = await sourcesGET(new Request(fullUrl))
        await sendFromWebResponse(res, resp); return
      }
      if (method === 'GET' && url.startsWith('/api/v1/tags')) {
        const resp = await tagsGET()
        await sendFromWebResponse(res, resp); return
      }
      res.statusCode = 404; res.end('Not found')
    } catch (e: any) {
      res.statusCode = 500; res.end(e?.message || 'error')
    }
  })
}

describe('Entities/Sources/Tags API', () => {
  const server = createTestServer()
  afterAll((done) => server.close(done))

  it('lists entities', async () => {
    const res = await request(server).get('/api/v1/entities').expect(200)
    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body.length).toBeGreaterThan(0)
  })

  it('lists sources', async () => {
    const res = await request(server).get('/api/v1/sources').expect(200)
    expect(Array.isArray(res.body)).toBe(true)
  })

  it('lists tags', async () => {
    const res = await request(server).get('/api/v1/tags').expect(200)
    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body[0]).toHaveProperty('slug')
  })
})
