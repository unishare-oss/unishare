import * as http from 'http'
import type { AddressInfo } from 'net'
import * as zlib from 'zlib'
import { fetchPinned } from './pinned-request'

/** A local server, reached through the pinned address rather than through DNS. */
describe('fetchPinned', () => {
  let server: http.Server
  let port: number
  let handler: http.RequestListener = () => undefined

  beforeAll(async () => {
    server = http.createServer((req, res) => handler(req, res))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    port = (server.address() as AddressInfo).port
  })

  afterAll(async () => {
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  const target = { address: '127.0.0.1', family: 4 as const }
  const options = { timeoutMs: 1000, maxBytes: 1024, headers: { 'user-agent': 'test' } }

  it('connects to the given address and keeps the real hostname in the Host header', async () => {
    let host: string | undefined
    handler = (req, res) => {
      host = req.headers.host
      res.writeHead(200, { 'content-type': 'text/html' })
      res.end('<title>ok</title>')
    }

    // A name that does not exist: reaching the server proves no DNS lookup was made.
    const page = await fetchPinned(
      new URL(`http://unresolvable.invalid:${port}/x`),
      target,
      options,
    )

    expect(page).toMatchObject({ status: 200, body: '<title>ok</title>' })
    expect(page.headers['content-type']).toBe('text/html')
    expect(host).toBe(`unresolvable.invalid:${port}`)
  })

  it('returns a redirect as it is, without following it', async () => {
    handler = (_req, res) => {
      res.writeHead(302, { location: 'http://10.0.0.1/' })
      res.end()
    }

    const page = await fetchPinned(new URL(`http://site.invalid:${port}/`), target, options)

    expect(page.status).toBe(302)
    expect(page.headers.location).toBe('http://10.0.0.1/')
  })

  it('reads no more than the size cap', async () => {
    handler = (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html' })
      res.end('a'.repeat(10_000))
    }

    const page = await fetchPinned(new URL(`http://site.invalid:${port}/`), target, options)

    expect(page.body.length).toBe(1024)
  })

  it('decompresses a gzipped page', async () => {
    handler = (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' })
      res.end(zlib.gzipSync('<title>zipped</title>'))
    }

    const page = await fetchPinned(new URL(`http://site.invalid:${port}/`), target, options)

    expect(page.body).toBe('<title>zipped</title>')
  })

  it('gives up on a server that never answers', async () => {
    handler = () => undefined

    await expect(
      fetchPinned(new URL(`http://site.invalid:${port}/`), target, { ...options, timeoutMs: 200 }),
    ).rejects.toThrow()
  })
})
