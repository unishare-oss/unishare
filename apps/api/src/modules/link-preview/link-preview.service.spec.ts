import { BadRequestException } from '@nestjs/common'
import * as dns from 'dns'
import { getLinkPreview } from 'link-preview-js'
import { LinkPreviewService } from './link-preview.service'

jest.mock('link-preview-js', () => ({ getLinkPreview: jest.fn() }))

describe('LinkPreviewService', () => {
  const service = new LinkPreviewService()
  const fetchPreview = jest.mocked(getLinkPreview)
  let lookup: jest.SpyInstance

  beforeEach(() => {
    fetchPreview.mockReset()
    lookup = jest
      .spyOn(dns.promises, 'lookup')
      .mockResolvedValue({ address: '93.184.216.34', family: 4 } as never)
  })

  afterEach(() => lookup.mockRestore())

  it('fetches the preview of a public page', async () => {
    fetchPreview.mockResolvedValue({ title: 'Example' } as never)

    await expect(service.getLinkPreview('https://example.com/page')).resolves.toEqual({
      title: 'Example',
    })
    expect(fetchPreview).toHaveBeenCalledWith('https://example.com/page', expect.any(Object))
  })

  it.each([
    ['an empty url', ''],
    ['a url that does not parse', 'not a url'],
    ['a non-web scheme', 'ftp://example.com/file'],
    ['localhost', 'http://localhost:3000'],
    ['a loopback address', 'http://127.0.0.1/admin'],
    ['a private address', 'http://10.0.0.5/'],
    ['the cloud metadata address', 'http://169.254.169.254/latest/meta-data'],
    ['a url that is too long', `https://example.com/${'a'.repeat(2001)}`],
  ])('refuses %s without fetching it', async (_name, url) => {
    await expect(service.getLinkPreview(url)).rejects.toBeInstanceOf(BadRequestException)
    expect(fetchPreview).not.toHaveBeenCalled()
  })

  it('refuses a public name that resolves to a private address', async () => {
    lookup.mockResolvedValue({ address: '192.168.1.10', family: 4 } as never)

    await expect(service.getLinkPreview('https://internal.example.com')).rejects.toThrow(
      'URL not allowed',
    )
    expect(fetchPreview).not.toHaveBeenCalled()
  })

  it('reports a page that cannot be fetched as a bad request, not a server fault', async () => {
    fetchPreview.mockRejectedValue(new Error('timeout'))

    await expect(service.getLinkPreview('https://example.com')).rejects.toThrow(
      'Could not fetch link preview',
    )
  })
})
