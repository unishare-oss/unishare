import { buildPdfReadingDoc } from './pdf-reading-doc'

jest.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  getDocument: jest.fn(),
  AnnotationMode: { DISABLE: 0 },
}))

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getDocument } = require('pdfjs-dist/legacy/build/pdf.mjs') as { getDocument: jest.Mock }

describe('buildPdfReadingDoc resource lifecycle', () => {
  it('rejects a 301-page PDF before loading any page', async () => {
    const destroy = jest.fn()
    const getPage = jest.fn()
    getDocument.mockReturnValueOnce({
      promise: Promise.resolve({ numPages: 301, getPage }),
      destroy,
    })

    await expect(buildPdfReadingDoc(Buffer.alloc(0))).resolves.toEqual({ status: 'TOO_LONG' })
    expect(getPage).not.toHaveBeenCalled()
    expect(destroy).toHaveBeenCalledTimes(1)
  })

  it('keeps this page’s text and continues after a figure operator list times out', async () => {
    jest.useFakeTimers()
    try {
      const pageTexts = [
        [
          { str: 'Background and scope', y: 245, fontName: 'Helvetica-Bold' },
          {
            str: 'First page body explaining the purpose of the document.',
            y: 200,
            fontName: 'pdf-font-2',
          },
        ],
        [{ str: 'Second page body.', y: 200, fontName: 'pdf-font-2' }],
      ]
      const pages = pageTexts.map((text) => ({
        view: [0, 0, 300, 300],
        commonObjs: new Map(),
        getTextContent: async () => ({
          items: text.map(({ str, y, fontName }) => ({
            str,
            fontName,
            transform: [10, 0, 0, 10, 50, y],
            width: 80,
          })),
        }),
        getOperatorList: jest.fn().mockResolvedValue({ fnArray: [], argsArray: [] }),
        cleanup: jest.fn(),
      }))
      pages[0].getOperatorList.mockReturnValue(new Promise(() => {}))
      const destroy = jest.fn()
      getDocument.mockReturnValueOnce({
        promise: Promise.resolve({ numPages: 2, getPage: (number: number) => pages[number - 1] }),
        destroy,
      })

      const result = buildPdfReadingDoc(Buffer.alloc(0))
      await jest.advanceTimersByTimeAsync(500)

      expect((await result).doc?.blocks).toEqual([
        { type: 'heading', page: 1, level: 3, text: 'Background and scope' },
        {
          type: 'paragraph',
          page: 1,
          runs: [{ text: 'First page body explaining the purpose of the document.' }],
        },
        { type: 'paragraph', page: 2, runs: [{ text: 'Second page body.' }] },
      ])
      expect(pages[0].getOperatorList).toHaveBeenCalledTimes(1)
      expect(pages[1].getOperatorList).toHaveBeenCalledTimes(1)
      for (const page of pages) expect(page.cleanup).toHaveBeenCalledTimes(1)
      expect(destroy).toHaveBeenCalledTimes(1)
    } finally {
      jest.useRealTimers()
    }
  })

  it('releases the page, then closes the document when text extraction throws', async () => {
    const cleanup = jest.fn()
    const destroy = jest.fn()
    const getTextContent = jest.fn().mockRejectedValue(new Error('cannot decode page'))
    const getPage = jest.fn().mockResolvedValue({ getTextContent, cleanup })
    getDocument.mockReturnValueOnce({ promise: Promise.resolve({ numPages: 1, getPage }), destroy })

    await expect(buildPdfReadingDoc(Buffer.alloc(0))).rejects.toThrow('cannot decode page')
    expect(cleanup).toHaveBeenCalledTimes(1)
    expect(destroy).toHaveBeenCalledTimes(1)
    expect(cleanup.mock.invocationCallOrder[0]).toBeLessThan(destroy.mock.invocationCallOrder[0])
  })
})
