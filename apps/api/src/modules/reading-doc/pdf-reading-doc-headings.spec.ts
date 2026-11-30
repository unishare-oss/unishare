import { buildPdfReadingDoc } from './pdf-reading-doc'

jest.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  getDocument: jest.fn(),
  AnnotationMode: { DISABLE: 0 },
}))

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getDocument } = require('pdfjs-dist/legacy/build/pdf.mjs') as { getDocument: jest.Mock }

function textItem(
  text: string,
  y: number,
  options: { size?: number; x?: number; bold?: boolean; rotated?: boolean } = {},
) {
  const { size = 10, x = 72, bold = false, rotated = false } = options
  return {
    str: text,
    fontName: bold ? 'boldFont' : 'regularFont',
    transform: rotated ? [0, size, -size, 0, x, y] : [size, 0, 0, size, x, y],
    width: (text.length * size) / 2,
    hasEOL: true,
  }
}

function textFixture(...pages: ReturnType<typeof textItem>[][]) {
  const getPage = jest.fn(async (page: number) => {
    const fonts = new Map<string, { name: string }>()
    return {
      view: [0, 0, 612, 792],
      getTextContent: async () => ({ items: pages[page - 1] }),
      getOperatorList: async () => {
        fonts.set('boldFont', { name: 'SUBSET+CMBX10' })
        fonts.set('regularFont', { name: 'SUBSET+CMR10' })
      },
      commonObjs: fonts,
      cleanup: jest.fn(),
    }
  })
  getDocument.mockReturnValueOnce({
    promise: Promise.resolve({ numPages: pages.length, getPage }),
    destroy: jest.fn(),
  })
  return buildPdfReadingDoc(Buffer.alloc(0))
}

const body = (y: number) =>
  textItem('The examples below illustrate the approach for sparse matrices.', y)

describe('buildPdfReadingDoc layout and heading heuristics', () => {
  it('recognizes a bold standalone heading at the body font size', async () => {
    const result = await textFixture([
      body(690),
      textItem('Evaluation', 664, { bold: true }),
      body(644),
      textItem('Inline emphasis', 633, { bold: true }),
      body(622),
    ])

    expect(result.doc?.blocks.filter((block) => block.type === 'heading')).toEqual([
      { type: 'heading', level: 3, text: 'Evaluation', page: 1 },
    ])
  })

  it('ranks detected headings by font size rather than their position', async () => {
    const result = await textFixture([
      textItem('Section heading', 710, { size: 12, bold: true }),
      body(690),
      textItem('Paper title', 650, { size: 18, bold: true }),
      body(620),
      textItem('Subsection heading', 595, { size: 11, bold: true }),
      body(575),
    ])

    expect(result.doc?.blocks.filter((block) => block.type === 'heading')).toEqual([
      { type: 'heading', level: 2, text: 'Section heading', page: 1 },
      { type: 'heading', level: 1, text: 'Paper title', page: 1 },
      { type: 'heading', level: 3, text: 'Subsection heading', page: 1 },
    ])
  })

  it('skips rotated text and preserves nearby horizontal text', async () => {
    const result = await textFixture([
      textItem('Rotated sidebar', 710, { size: 30, bold: true, rotated: true }),
      body(690),
    ])

    expect(result.doc?.blocks).toEqual([
      {
        type: 'paragraph',
        page: 1,
        runs: [{ text: 'The examples below illustrate the approach for sparse matrices.' }],
      },
    ])
  })

  it('never promotes a label repeated more than twice to a heading', async () => {
    const result = await textFixture(
      [textItem('Repeated diagram label', 650, { size: 18, bold: true }), body(600)],
      [textItem('Repeated diagram label', 640, { size: 18, bold: true }), body(600)],
      [textItem('Repeated diagram label', 630, { size: 18, bold: true }), body(600)],
    )

    expect(result.doc?.blocks.filter((block) => block.type === 'heading')).toEqual([])
    expect(result.doc?.blocks).toContainEqual({
      type: 'paragraph',
      page: 1,
      runs: [{ text: 'Repeated diagram label' }],
    })
  })

  it('keeps short cells when three columns repeat across two rows', async () => {
    const result = await textFixture([
      body(700),
      textItem('Name', 630, { x: 72 }),
      textItem('Day', 625, { x: 222 }),
      textItem('Status', 620, { x: 372 }),
      textItem('Team A', 612, { x: 73 }),
      textItem('Monday', 607, { x: 221 }),
      textItem('Done', 602, { x: 374 }),
      body(550),
    ])
    expect(result.doc?.blocks).toContainEqual({
      type: 'paragraph',
      page: 1,
      runs: [{ text: 'Name Day Status Team A Monday Done' }],
    })
  })

  it('ignores scattered short labels while keeping the nearby section and caption', async () => {
    const result = await textFixture([
      textItem('Attention Visualizations', 700, { size: 12, bold: true }),
      textItem('Input', 620, { size: 20, x: 105, bold: true }),
      textItem('Output', 611, { x: 385 }),
      textItem('Key', 603, { x: 180 }),
      textItem('Query', 595, { x: 425 }),
      textItem('Value', 587, { x: 220 }),
      body(545),
    ])
    expect(result.doc?.blocks).toEqual([
      { type: 'heading', level: 1, text: 'Attention Visualizations', page: 1 },
      {
        type: 'paragraph',
        page: 1,
        runs: [{ text: 'The examples below illustrate the approach for sparse matrices.' }],
      },
    ])
  })
})
