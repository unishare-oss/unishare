import { BadRequestException } from '@nestjs/common'
import * as dns from 'dns'
import { Readable } from 'stream'
import type { CachedPreview, LinkPreviewCache } from './link-preview.cache'
import { LinkPreviewService } from './link-preview.service'
import { fetchPinned } from './pinned-request'

jest.mock('./pinned-request', () => ({ fetchPinned: jest.fn() }))

const HTML = '<html><head><meta property="og:title" content="Example page"></head></html>'

/** A fresh stream per call, as every real response has its own body. */
const respond = (status: number, headers: Record<string, string>, body: string) => () =>
  Promise.resolve({ status, headers, body: Readable.from(body ? [body] : []) })

/** An in-memory stand-in for the Redis cache. */
function memoryCache() {
  const entries = new Map<string, CachedPreview>()
  const cache = {
    get: jest.fn(async (url: string) => entries.get(url) ?? null),
    set: jest.fn(async (url: string, entry: CachedPreview) => {
      entries.set(url, entry)
    }),
  }
  return { cache, entries }
}

describe('LinkPreviewService with a cache', () => {
  const fetch = jest.mocked(fetchPinned)

  beforeEach(() => {
    fetch.mockReset()
    jest
      .spyOn(dns.promises, 'lookup')
      .mockResolvedValue([{ address: '93.184.216.34', family: 4 }] as never)
  })
  afterEach(() => jest.restoreAllMocks())

  it('fetches a link once, then answers from the cache', async () => {
    const { cache } = memoryCache()
    const service = new LinkPreviewService(cache as unknown as LinkPreviewCache)
    fetch.mockImplementation(respond(200, { 'content-type': 'text/html' }, HTML))

    const first = await service.getLinkPreview('https://example.com/a')
    const second = await service.getLinkPreview('https://example.com/a')

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(second).toEqual(first)
    expect(first).toMatchObject({ title: 'Example page' })
  })

  it('keys the same page written two ways as one', async () => {
    const { cache } = memoryCache()
    const service = new LinkPreviewService(cache as unknown as LinkPreviewCache)
    fetch.mockImplementation(respond(200, { 'content-type': 'text/html' }, HTML))

    await service.getLinkPreview('https://EXAMPLE.com/a')
    await service.getLinkPreview('https://example.com/a')

    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('remembers a link that has no preview, with the same error', async () => {
    const { cache, entries } = memoryCache()
    const service = new LinkPreviewService(cache as unknown as LinkPreviewCache)
    fetch.mockImplementation(respond(404, {}, ''))

    await expect(service.getLinkPreview('https://example.com/gone')).rejects.toThrow(
      'Could not fetch link preview',
    )
    await expect(service.getLinkPreview('https://example.com/gone')).rejects.toThrow(
      BadRequestException,
    )

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(entries.get('https://example.com/gone')).toEqual({
      ok: false,
      message: 'Could not fetch link preview',
    })
  })

  it('refuses a bad URL without reading the cache', async () => {
    const { cache } = memoryCache()
    const service = new LinkPreviewService(cache as unknown as LinkPreviewCache)

    await expect(service.getLinkPreview('ftp://example.com/')).rejects.toThrow(
      'Only http and https URLs are allowed',
    )
    expect(cache.get).not.toHaveBeenCalled()
    expect(cache.set).not.toHaveBeenCalled()
  })

  it('still works with no cache at all', async () => {
    const service = new LinkPreviewService()
    fetch.mockImplementation(respond(200, { 'content-type': 'text/html' }, HTML))

    await expect(service.getLinkPreview('https://example.com/a')).resolves.toMatchObject({
      title: 'Example page',
    })
  })
})
