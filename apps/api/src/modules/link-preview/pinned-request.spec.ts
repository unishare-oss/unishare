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

  it('accepts the large headers big sites send', async () => {
    // Gemini's share pages send about 26 KB of headers; Node's own default stops at 16 KB.
    handler = (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html', 'x-policy': 'p'.repeat(30_000) })
      res.end('<title>ok</title>')
    }

    const page = await fetchPinned(new URL(`http://site.invalid:${port}/`), target, options)

    expect(page).toMatchObject({ status: 200, body: '<title>ok</title>' })
  })

  it('still refuses headers past the cap', async () => {
    handler = (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html', 'x-policy': 'p'.repeat(100_000) })
      res.end('<title>ok</title>')
    }

    await expect(
      fetchPinned(new URL(`http://site.invalid:${port}/`), target, options),
    ).rejects.toThrow(/header/i)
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

  it.each([
    [
      'a gzipped body',
      { 'content-encoding': 'gzip' },
      zlib.gzipSync('a'.repeat(5000)).subarray(0, 40),
    ],
    ['a plain body', {}, Buffer.from('a'.repeat(100))],
  ])('fails instead of hanging when %s is cut off part way', async (_name, extra, partial) => {
    handler = (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html', 'content-length': '100000', ...extra })
      res.write(partial)
      // Ends the connection with the declared length unmet: the body breaks off part way.
      setTimeout(() => res.socket?.destroy(), 20)
    }

    await expect(
      // A cap above the body, so the cut-off is what ends it, not the size limit.
      fetchPinned(new URL(`http://site.invalid:${port}/`), target, {
        ...options,
        maxBytes: 1_000_000,
        timeoutMs: 2000,
      }),
    ).rejects.toThrow()
  })

  it('fails and closes the connection when the compressed bytes are bad', async () => {
    let closed = false
    handler = (req, res) => {
      req.socket.on('close', () => (closed = true))
      res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' })
      // Not gzip at all, and the response is left open.
      res.write('this is not compressed')
    }

    await expect(
      fetchPinned(new URL(`http://site.invalid:${port}/`), target, { ...options, timeoutMs: 2000 }),
    ).rejects.toThrow()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(closed).toBe(true)
  })
})
