import * as dns from 'dns'
import { Readable } from 'stream'
import { fetchPinned, type FetchedPage } from './pinned-request'
import { LinkCopyReason, LinkFetchError } from './link-fetch-error'
import { safeFetch } from './safe-fetch'

jest.mock('./pinned-request', () => ({ fetchPinned: jest.fn() }))

const pinned = jest.mocked(fetchPinned)
const headers = { 'content-type': 'application/octet-stream' }
const page = (overrides: Partial<FetchedPage> = {}): FetchedPage => ({
  status: 200,
  headers,
  body: Readable.from([Buffer.from([0, 255, 128, 1])]),
  ...overrides,
})

function resolves(addresses: string[]) {
  jest
    .spyOn(dns.promises, 'lookup')
    .mockResolvedValue(
      addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })) as never,
    )
}

describe('safeFetch', () => {
  beforeEach(() => {
    pinned.mockReset()
    resolves(['93.184.216.34'])
  })

  afterEach(() => jest.restoreAllMocks())

  it('preserves binary bytes and returns redirect hops and finalUrl', async () => {
    pinned
      .mockResolvedValueOnce(page({ status: 302, headers: { location: '/file' } }))
      .mockResolvedValueOnce(page())
    const result = await safeFetch('https://example.com/start', {
      allowedTypes: ['application/octet-stream'],
      maxBytes: 32,
      timeoutMs: 1000,
    })
    const chunks: Buffer[] = []
    for await (const chunk of result.body) chunks.push(Buffer.from(chunk))
    expect(Buffer.concat(chunks)).toEqual(Buffer.from([0, 255, 128, 1]))
    expect(result.finalUrl).toBe('https://example.com/file')
    expect(result.hops).toEqual(['https://example.com/file'])
  })

  it('blocks a redirect to a private address at that hop', async () => {
    pinned.mockResolvedValueOnce(
      page({ status: 302, headers: { location: 'http://10.0.0.1/private' } }),
    )
    await expect(
      safeFetch('https://example.com/start', {
        allowedTypes: ['application/octet-stream'],
        maxBytes: 32,
        timeoutMs: 1000,
      }),
    ).rejects.toMatchObject({ reason: LinkCopyReason.blocked })
    expect(pinned).toHaveBeenCalledTimes(1)
  })

  it('reports DNS lookup failures as unreachable', async () => {
    jest.spyOn(dns.promises, 'lookup').mockRejectedValue(new Error('ENOTFOUND'))
    await expect(
      safeFetch('https://example.com/', {
        allowedTypes: ['application/octet-stream'],
        maxBytes: 32,
        timeoutMs: 1000,
      }),
    ).rejects.toMatchObject({ reason: LinkCopyReason.unreachable })
  })

  it('reports a stalled DNS lookup as timeout', async () => {
    jest
      .spyOn(dns.promises, 'lookup')
      .mockImplementation(() => new Promise(() => undefined) as never)
    await expect(
      safeFetch('https://example.com/', {
        allowedTypes: ['application/octet-stream'],
        maxBytes: 32,
        timeoutMs: 10,
      }),
    ).rejects.toMatchObject({ reason: LinkCopyReason.timeout })
  })

  it('reports too many redirects', async () => {
    pinned.mockResolvedValue(page({ status: 302, headers: { location: '/again' } }))
    await expect(
      safeFetch('https://example.com/start', {
        allowedTypes: ['application/octet-stream'],
        maxBytes: 32,
        timeoutMs: 1000,
      }),
    ).rejects.toMatchObject({ reason: LinkCopyReason.redirects })
  })

  it('reports a redirect without Location as unreachable', async () => {
    pinned.mockResolvedValue(page({ status: 302, headers: {} }))
    await expect(
      safeFetch('https://example.com/start', {
        allowedTypes: ['application/octet-stream'],
        maxBytes: 32,
        timeoutMs: 1000,
      }),
    ).rejects.toMatchObject({ reason: LinkCopyReason.unreachable })
  })

  it('rejects a response with a disallowed content type', async () => {
    pinned.mockResolvedValue(page({ headers: { 'content-type': 'text/html' } }))
    await expect(
      safeFetch('https://example.com/file', {
        allowedTypes: ['application/pdf'],
        maxBytes: 32,
        timeoutMs: 1000,
      }),
    ).rejects.toMatchObject({ reason: LinkCopyReason.wrong_type })
  })

  it('rejects an over-cap Content-Length before returning a body', async () => {
    pinned.mockResolvedValue(page({ headers: { ...headers, 'content-length': '33' } }))
    await expect(
      safeFetch('https://example.com/file', {
        allowedTypes: ['application/octet-stream'],
        maxBytes: 32,
        timeoutMs: 1000,
      }),
    ).rejects.toMatchObject({ reason: LinkCopyReason.too_large })
  })

  it('keeps the fitting bytes from a crossing chunk before too_large', async () => {
    pinned.mockResolvedValue(
      page({
        headers: { ...headers, 'content-length': '1' },
        body: Readable.from([Buffer.from([1, 2, 3, 4, 5])]),
      }),
    )
    const result = await safeFetch('https://example.com/file', {
      allowedTypes: ['application/octet-stream'],
      maxBytes: 4,
      timeoutMs: 1000,
    })
    const chunks: Buffer[] = []
    await expect(async () => {
      for await (const chunk of result.body) chunks.push(Buffer.from(chunk))
    }).rejects.toMatchObject({ reason: LinkCopyReason.too_large })
    expect(Buffer.concat(chunks)).toEqual(Buffer.from([1, 2, 3, 4]))
  })

  it('reports timeout when the body stalls after sending bytes', async () => {
    let sent = false
    const body = new Readable({
      read() {
        if (!sent) {
          sent = true
          this.push(Buffer.from('prefix'))
        }
      },
    })
    pinned.mockResolvedValue(page({ body }))
    const result = await safeFetch('https://example.com/file', {
      allowedTypes: ['application/octet-stream'],
      maxBytes: 32,
      timeoutMs: 200,
    })
    const consuming = (async () => {
      for await (const _chunk of result.body) {
        /* consume */
      }
    })()
    await expect(consuming).rejects.toMatchObject({ reason: LinkCopyReason.timeout })
  })

  it('raises LinkFetchError for reason-coded failures', async () => {
    pinned.mockResolvedValue(page({ headers: { 'content-type': 'text/html' } }))
    await expect(
      safeFetch('https://example.com/file', {
        allowedTypes: ['application/pdf'],
        maxBytes: 32,
        timeoutMs: 1000,
      }),
    ).rejects.toBeInstanceOf(LinkFetchError)
  })
})
