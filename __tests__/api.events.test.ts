import { describe, it, expect, afterAll } from 'bun:test'
import { createServer, IncomingMessage, ServerResponse } from 'http'
import request from 'supertest'

// Import route handlers to be tested
import { GET as eventsGET } from '@/app/api/v1/events/route'
import { GET as eventByIdGET } from '@/app/api/v1/events/[id]/route'

function sendFromWebResponse(res: ServerResponse, resp: Response) {
  res.statusCode = resp.status
  resp.headers.forEach((value, key) => {
    res.setHeader(key, value)
  })
  return resp.arrayBuffer().then((ab) => {
    const buf = Buffer.from(ab)
    res.end(buf)
  })
}

function createTestServer() {
  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const method = req.method || 'GET'
    const url = req.url || '/'
    const fullUrl = `http://localhost${url}`
    const u = new URL(fullUrl)

    try {
      if (method === 'GET' && u.pathname === '/api/v1/events') {
        const resp = await eventsGET(new Request(fullUrl, { method: 'GET' }))
        await sendFromWebResponse(res, resp)
        return
      }
      const match = u.pathname.match(/^\/api\/v1\/events\/([^/]+)$/)
      if (method === 'GET' && match) {
        const id = match[1]
        const resp = await eventByIdGET(new Request(fullUrl, { method: 'GET' }), { params: { id } } as any)
        await sendFromWebResponse(res, resp)
        return
      }
      res.statusCode = 404
      res.end('Not found')
    } catch (err: any) {
      res.statusCode = 500
      res.end(`Error: ${err?.message || 'unknown'}`)
    }
  })
  return server
}

describe('Events API', () => {
  const server = createTestServer()

  afterAll((done) => server.close(done))

  it('lists events', async () => {
    const res = await request(server).get('/api/v1/events').expect(200)
    expect(res.body).toHaveProperty('items')
    expect(Array.isArray(res.body.items)).toBe(true)
    expect(res.body.total).toBeGreaterThanOrEqual(res.body.items.length)
  })

  it('filters by date range', async () => {
    const res = await request(server)
      .get('/api/v1/events')
      .query({ from: '1910-01-01', to: '1920-12-31' })
      .expect(200)
    const items = res.body.items as any[]
    expect(items.length).toBeGreaterThan(0)
    for (const ev of items) {
      const s = new Date(ev.startDate).getTime()
      expect(s).toBeGreaterThanOrEqual(new Date('1910-01-01').getTime())
      expect(s).toBeLessThanOrEqual(new Date('1920-12-31').getTime())
    }
  })

  it('returns event by id', async () => {
    const res = await request(server).get('/api/v1/events/event-1848-communist-manifesto').expect(200)
    expect(res.body.id).toBe('event-1848-communist-manifesto')
    expect(res.body.title).toMatch(/Manifesto/i)
  })
})
