import { boundPreview, MAX_CACHED_PREVIEW_BYTES, PREVIEW_LIMITS } from './bounded-preview'

describe('boundPreview', () => {
  /** The shape of the 1 MB preview a hostile page produced before the limits. */
  const hostile = {
    url: 'https://e.com/',
    title: 't'.repeat(50_000),
    description: 'x'.repeat(900 * 1024),
    siteName: 's'.repeat(10_000),
    mediaType: 'website',
    contentType: 'text/html',
    images: Array.from({ length: 2000 }, (_, i) => `https://e.com/${i}.png`),
    videos: [{ url: 'https://e.com/v.mp4' }],
    favicons: Array.from({ length: 50 }, (_, i) => `https://e.com/f${i}.ico`),
  }

  it('cuts every field a card shows', () => {
    const p = boundPreview(hostile)

    expect(p.title).toHaveLength(PREVIEW_LIMITS.title)
    expect(p.description).toHaveLength(PREVIEW_LIMITS.description)
    expect(p.siteName).toHaveLength(PREVIEW_LIMITS.siteName)
    expect(p.images).toHaveLength(PREVIEW_LIMITS.images)
    expect(p.favicons).toHaveLength(PREVIEW_LIMITS.favicons)
    expect(p.videos).toEqual([])
    expect(p.mediaType).toBe('website')
  })

  it('fits the cache once cut', () => {
    expect(Buffer.byteLength(JSON.stringify(boundPreview(hostile)))).toBeLessThan(
      MAX_CACHED_PREVIEW_BYTES,
    )
  })

  it('drops image URLs too long to be real', () => {
    const p = boundPreview({
      images: ['https://e.com/' + 'a'.repeat(5000), 'https://e.com/ok.png'],
    })

    expect(p.images).toEqual(['https://e.com/ok.png'])
  })

  it('leaves an ordinary preview as it is', () => {
    const ordinary = {
      url: 'https://github.com/',
      title: 'GitHub',
      description: 'Where software is built',
      siteName: 'GitHub',
      images: ['https://github.githubassets.com/og.png'],
    }
    expect(boundPreview(ordinary)).toEqual(ordinary)
  })
})
