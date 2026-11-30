import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildPdfReadingDoc, READING_DOC_VERSION } from './pdf-reading-doc'

const fixtures = join(__dirname, '../../../test/fixtures')

describe('buildPdfReadingDoc', () => {
  it('turns a real PDF into headings and joined paragraphs with original page numbers', async () => {
    const result = await buildPdfReadingDoc(readFileSync(join(fixtures, 'golden/document.pdf')))

    expect(result).toMatchObject({
      status: 'READY',
      doc: {
        version: READING_DOC_VERSION,
        source: 'pdf',
        blocks: expect.arrayContaining([
          { type: 'heading', level: 1, text: '1. Vector Spaces and Subspaces', page: 1 },
          {
            type: 'paragraph',
            runs: [{ text: expect.stringContaining('smallest subspace containing both.') }],
            page: 1,
          },
          { type: 'heading', level: 1, text: '2. Linear Independence and Basis', page: 2 },
        ]),
      },
    })
  })
  it('drops repeating margins and keeps bullets and numbered steps in separate lists', async () => {
    const result = await buildPdfReadingDoc(readFileSync(join(fixtures, 'reading-slides.pdf')))

    expect(result.status).toBe('READY')
    expect(result.doc?.blocks.filter((block) => 'page' in block && block.page === 1)).toEqual([
      { type: 'heading', level: 1, text: 'Projection shortcuts', page: 1 },
      {
        type: 'paragraph',
        page: 1,
        runs: [
          { text: 'First use the orthogonality identities. Then apply them to the target vector.' },
        ],
      },
      {
        type: 'list',
        ordered: false,
        page: 1,
        items: [[{ text: 'Choose a basis' }], [{ text: 'Verify independence' }]],
      },
      {
        type: 'list',
        ordered: true,
        page: 1,
        items: [[{ text: 'Square each length' }], [{ text: 'Add the results' }]],
      },
    ])
    expect(JSON.stringify(result.doc)).not.toContain('Page 2 of 2')
  })

  it('merges wrapped heading lines and treats a small coloured notice as body text', async () => {
    const result = await buildPdfReadingDoc(
      readFileSync(join(fixtures, 'reading-wrapped-heading.pdf')),
    )

    expect(result.doc?.blocks.filter((block) => block.type === 'heading')).toEqual([
      { type: 'heading', level: 1, page: 1, text: 'Matrix factorization for sparse data' },
    ])
    expect(result.doc?.blocks).toContainEqual({
      type: 'paragraph',
      page: 1,
      runs: [{ text: 'Preprint notice' }],
    })
  })

  it('emits the text-free vector figure and keeps the surrounding text', async () => {
    const result = await buildPdfReadingDoc(readFileSync(join(fixtures, 'reading-figures.pdf')))
    expect(result).toMatchObject({ status: 'READY', doc: { version: 6 } })

    expect(result.doc?.blocks.filter((block) => 'page' in block && block.page === 1)).toEqual([
      { type: 'paragraph', page: 1, runs: [{ text: 'Text above.' }] },
      { type: 'paragraph', page: 1, runs: [{ text: 'Image label' }] },
      { type: 'paragraph', page: 1, runs: [{ text: 'Text between.' }] },
      { type: 'figure', page: 1, box: [70, 80, 90, 60] },
      { type: 'paragraph', page: 1, runs: [{ text: 'Vector label' }] },
      { type: 'paragraph', page: 1, runs: [{ text: 'Caption below.' }] },
    ])
  })

  it('keeps the text of a ruled table in Reading view', async () => {
    const result = await buildPdfReadingDoc(readFileSync(join(fixtures, 'reading-figures.pdf')))

    const blocks = result.doc?.blocks.filter((block) => 'page' in block && block.page === 2)
    expect(blocks?.some((block) => block.type === 'figure')).toBe(false)
    expect(blocks).toContainEqual({
      type: 'paragraph',
      page: 2,
      runs: [{ text: 'North 20 40' }],
    })
  })

  it('merges the gap below a table caption with its drawing and stops at the following prose', async () => {
    const result = await buildPdfReadingDoc(readFileSync(join(fixtures, 'reading-figures.pdf')))

    expect(result.doc?.blocks.filter((block) => 'page' in block && block.page === 3)).toEqual([
      { type: 'paragraph', page: 3, runs: [{ text: 'Context above.' }] },
      { type: 'paragraph', page: 3, runs: [{ text: 'Table 1: Graphic table.' }] },
      { type: 'figure', page: 3, box: [20, 107, 250, 105] },
      { type: 'paragraph', page: 3, runs: [{ text: 'Body prose below the table.' }] },
    ])
  })

  it('uses the empty band above Figure 1 to include a six-megapixel embedded image', async () => {
    const result = await buildPdfReadingDoc(
      readFileSync(join(fixtures, 'reading-raster-backgrounds.pdf')),
    )

    expect(result.doc?.blocks.filter((block) => 'page' in block && block.page === 1)).toEqual([
      { type: 'paragraph', page: 1, runs: [{ text: 'Text above.' }] },
      { type: 'figure', page: 1, box: [30, 130, 240, 137] },
      { type: 'paragraph', page: 1, runs: [{ text: 'Figure 1: Embedded image.' }] },
      { type: 'paragraph', page: 1, runs: [{ text: 'Text below.' }] },
    ])
  })

  it('skips raster operators at maxImageSize zero with unpatched PDF.js', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pdfjs = require('pdfjs-dist/legacy/build/pdf.mjs') as typeof import('pdfjs-dist')
    const loading = pdfjs.getDocument({
      data: new Uint8Array(readFileSync(join(fixtures, 'reading-raster-backgrounds.pdf'))),
      maxImageSize: 0,
    })
    try {
      const page = await (await loading.promise).getPage(1)
      const { fnArray } = await page.getOperatorList({
        annotationMode: pdfjs.AnnotationMode.DISABLE,
      })
      expect(fnArray).not.toContain(pdfjs.OPS.paintImageXObject)
    } finally {
      await loading.destroy()
    }
  })

  it('preserves slide and OCR text without emitting full-page background figures', async () => {
    const result = await buildPdfReadingDoc(
      readFileSync(join(fixtures, 'reading-raster-backgrounds.pdf')),
    )

    expect(result.doc?.blocks.filter((block) => 'page' in block && block.page > 1)).toEqual([
      {
        type: 'paragraph',
        page: 2,
        runs: [{ text: 'The slide background does not hide body text.' }],
      },
      {
        type: 'paragraph',
        page: 3,
        runs: [{ text: 'Searchable words from the scanned original.' }],
      },
    ])
  })

  it('marks a PDF with no text as scanned', async () => {
    await expect(
      buildPdfReadingDoc(readFileSync(join(fixtures, 'reading-no-text.pdf'))),
    ).resolves.toEqual({
      status: 'SCANNED',
    })
  })
})
