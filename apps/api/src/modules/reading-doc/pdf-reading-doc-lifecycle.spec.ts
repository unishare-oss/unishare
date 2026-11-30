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
