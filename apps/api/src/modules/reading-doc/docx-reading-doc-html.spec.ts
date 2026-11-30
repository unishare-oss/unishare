import mammoth from 'mammoth'
import { buildDocxReadingDoc } from './docx-reading-doc'

jest.mock('@/modules/ai/extraction/archive-guard', () => ({ assertSafeZipArchive: jest.fn() }))

type FakeImage = { contentType: string; altText?: string; bytes: Buffer }
type Convert = (image: unknown) => Promise<{ tag: { attributes: Record<string, string> } }[]>

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(8)])
const png = (size: number) => Buffer.concat([PNG, Buffer.alloc(Math.max(0, size - PNG.length))])
const MB = 1024 * 1024

/** Stands in for mammoth: `{0}` placeholders in the HTML are replaced by converted images. */
function mockMammoth(html: string, images: FakeImage[] = []) {
  jest.spyOn(mammoth, 'convertToHtml').mockImplementation((async (
    _input: unknown,
    options: { convertImage: Convert },
  ) => {
    let out = html
    for (const [index, image] of images.entries()) {
      const [element] = await options.convertImage({
        contentType: image.contentType,
        altText: image.altText,
        readAsBuffer: async () => image.bytes,
      })
      const { src, alt } = element.tag.attributes
      out = out.replace(`{${index}}`, `<img alt="${alt ?? ''}" src="${src}" />`)
    }
    return { value: out, messages: [] }
  }) as never)
}

const build = () => buildDocxReadingDoc(Buffer.from('zip'), 'f1')

afterEach(() => jest.restoreAllMocks())

describe('buildDocxReadingDoc HTML walking', () => {
  it('keeps text after a nested list with its own item', async () => {
    mockMammoth('<ul><li>A<ul><li>B</li></ul>C</li><li>D</li></ul><p>After</p>')

    const result = await build()

    expect(result.doc?.blocks).toEqual([
      { type: 'list', ordered: false, items: [[{ text: 'AC' }], [{ text: 'B' }], [{ text: 'D' }]] },
      { type: 'paragraph', runs: [{ text: 'After' }] },
    ])
  })

  it('decodes numeric and named entities to plain text', async () => {
    mockMammoth('<p>It&#8217;s &amp; &#x41; &lt;script&gt;x&lt;/script&gt;</p>')

    const result = await build()

    expect(result.doc?.blocks).toEqual([
      { type: 'paragraph', runs: [{ text: 'It’s & A <script>x</script>' }] },
    ])
  })

  it('skips an image whose bytes do not match its declared type', async () => {
    mockMammoth('<p>Text</p>{0}', [{ contentType: 'image/jpeg', bytes: PNG }])

    const result = await build()

    expect(result.images).toEqual([])
    expect(result.doc?.blocks).toEqual([{ type: 'paragraph', runs: [{ text: 'Text' }] }])
  })

  it('keeps an image at 5 MB and skips one just over it', async () => {
    mockMammoth('<p>Text</p>{0}{1}', [
      { contentType: 'image/png', altText: 'ok', bytes: png(5 * MB) },
      { contentType: 'image/png', altText: 'big', bytes: png(5 * MB + 1) },
    ])

    const result = await build()

    expect(result.images.map((image) => image.fileKey)).toEqual(['reading/f1/1.png'])
    expect(result.doc?.blocks.filter((block) => block.type === 'image')).toEqual([
      { type: 'image', fileKey: 'reading/f1/1.png', alt: 'ok' },
    ])
  })

  it('stores at most 100 images', async () => {
    const images = Array.from({ length: 101 }, () => ({ contentType: 'image/png', bytes: png(16) }))
    mockMammoth(`<p>Text</p>${images.map((_, index) => `{${index}}`).join('')}`, images)

    const result = await build()

    expect(result.images).toHaveLength(100)
    expect(result.doc?.blocks.filter((block) => block.type === 'image')).toHaveLength(100)
  })
})
