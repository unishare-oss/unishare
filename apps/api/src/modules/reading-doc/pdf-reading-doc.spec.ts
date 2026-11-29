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

  it('marks a PDF with no text as scanned', async () => {
    await expect(
      buildPdfReadingDoc(readFileSync(join(fixtures, 'reading-no-text.pdf'))),
    ).resolves.toEqual({
      status: 'SCANNED',
    })
  })
})
