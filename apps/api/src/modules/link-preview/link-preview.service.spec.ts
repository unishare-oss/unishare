import { BadRequestException } from '@nestjs/common'
import * as dns from 'dns'
import { LinkPreviewService } from './link-preview.service'
import { fetchPinned, type FetchedPage } from './pinned-request'

jest.mock('./pinned-request', () => ({ fetchPinned: jest.fn() }))

const HTML =
  '<html><head><title>Example</title><meta property="og:title" content="Example page"></head></html>'

const page = (overrides: Partial<FetchedPage> = {}): FetchedPage => ({
  status: 200,
  headers: { 'content-type': 'text/html; charset=utf-8' },
  body: HTML,
  ...overrides,
})
const redirect = (location: string): FetchedPage => ({
  status: 302,
  headers: { location },
  body: '',
})

describe('LinkPreviewService', () => {
  const service = new LinkPreviewService()
  const fetch = jest.mocked(fetchPinned)
  let lookup: jest.SpyInstance

  /** Answers for each name, as dns.lookup with `all` would give them. */
  function resolves(answers: Record<string, string[]>) {
    lookup.mockImplementation(async (host: string) => {
      const addresses = answers[host]
      if (!addresses) throw new Error('ENOTFOUND')
      return addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))
    })
  }

  beforeEach(() => {
    fetch.mockReset()
    lookup = jest.spyOn(dns.promises, 'lookup')
    resolves({ 'example.com': ['93.184.216.34'], 'www.example.com': ['93.184.216.35'] })
  })

  afterEach(() => lookup.mockRestore())

  it('previews a public page, connecting to the address it checked', async () => {
    fetch.mockResolvedValue(page())

    const preview = await service.getLinkPreview('https://example.com/page')

    expect(preview).toMatchObject({ title: 'Example page' })
    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, target] = fetch.mock.calls[0]
    expect(url.href).toBe('https://example.com/page')
    expect(target).toEqual({ address: '93.184.216.34', family: 4 })
  })

  it.each([
    ['an empty url', ''],
    ['a url that does not parse', 'not a url'],
    ['a non-web scheme', 'ftp://example.com/file'],
    ['localhost', 'http://localhost:3000'],
    ['a localhost subdomain', 'http://api.localhost/'],
    ['a loopback literal', 'http://127.0.0.1/admin'],
    ['a private literal', 'http://10.0.0.5/'],
    ['the metadata address', 'http://169.254.169.254/latest/meta-data'],
    ['an IPv6 loopback literal', 'http://[::1]/'],
    ['an IPv4-mapped private literal', 'http://[::ffff:10.0.0.1]/'],
    ['credentials in the url', 'https://user:pass@example.com/'],
    ['a url that is too long', `https://example.com/${'a'.repeat(2001)}`],
  ])('refuses %s without fetching it', async (_name, url) => {
    await expect(service.getLinkPreview(url)).rejects.toBeInstanceOf(BadRequestException)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('refuses a name that resolves to a private address', async () => {
    resolves({ 'internal.example.com': ['192.168.1.10'] })

    await expect(service.getLinkPreview('https://internal.example.com')).rejects.toThrow(
      'URL not allowed',
    )
    expect(fetch).not.toHaveBeenCalled()
  })

  it('refuses a name with any private answer among public ones', async () => {
    resolves({ 'mixed.example.com': ['93.184.216.34', '10.0.0.1'] })

    await expect(service.getLinkPreview('https://mixed.example.com')).rejects.toThrow(
      'URL not allowed',
    )
    expect(fetch).not.toHaveBeenCalled()
  })

  it('follows a redirect to another public page, checking it first', async () => {
    fetch
      .mockResolvedValueOnce(redirect('https://www.example.com/page'))
      .mockResolvedValueOnce(page())

    await expect(service.getLinkPreview('http://example.com/page')).resolves.toMatchObject({
      title: 'Example page',
    })
    expect(fetch.mock.calls[1][0].href).toBe('https://www.example.com/page')
    expect(fetch.mock.calls[1][1]).toEqual({ address: '93.184.216.35', family: 4 })
  })

  it('resolves a relative redirect against the page that sent it', async () => {
    fetch.mockResolvedValueOnce(redirect('/moved')).mockResolvedValueOnce(page())

    await service.getLinkPreview('https://example.com/old')

    expect(fetch.mock.calls[1][0].href).toBe('https://example.com/moved')
  })

  it.each([
    ['a private address', 'http://10.0.0.1/'],
    ['the metadata address', 'http://169.254.169.254/latest/meta-data'],
    ['localhost', 'http://localhost/admin'],
  ])('refuses a redirect to %s', async (_name, location) => {
    fetch.mockResolvedValueOnce(redirect(location))

    await expect(service.getLinkPreview('https://example.com')).rejects.toThrow('URL not allowed')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('refuses a redirect to a name that resolves privately', async () => {
    resolves({ 'example.com': ['93.184.216.34'], 'evil.example.com': ['127.0.0.1'] })
    fetch.mockResolvedValueOnce(redirect('https://evil.example.com/'))

    await expect(service.getLinkPreview('https://example.com')).rejects.toThrow('URL not allowed')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('gives up after a few redirects', async () => {
    fetch.mockResolvedValue(redirect('https://example.com/again'))

    await expect(service.getLinkPreview('https://example.com')).rejects.toThrow(
      'Too many redirects',
    )
    expect(fetch).toHaveBeenCalledTimes(4)
  })

  it('treats a malformed redirect location as a bad request', async () => {
    fetch.mockResolvedValueOnce(redirect('http://['))

    await expect(service.getLinkPreview('https://example.com')).rejects.toBeInstanceOf(
      BadRequestException,
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('previews only HTML', async () => {
    fetch.mockResolvedValue(page({ headers: { 'content-type': 'application/pdf' } }))

    await expect(service.getLinkPreview('https://example.com/file.pdf')).rejects.toThrow(
      'No preview for this link',
    )
  })

  it.each([
    ['an error status', () => fetch.mockResolvedValue(page({ status: 404 }))],
    ['a failed request', () => fetch.mockRejectedValue(new Error('timed out'))],
  ])('reports %s as a bad request, not a server fault', async (_name, arrange) => {
    arrange()

    await expect(service.getLinkPreview('https://example.com')).rejects.toThrow(
      'Could not fetch link preview',
    )
  })
})
