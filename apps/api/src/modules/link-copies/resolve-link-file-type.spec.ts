import { storedZip } from '../../../test/fixtures/stored-zip'
import { resolveLinkFileType } from './resolve-link-file-type'

describe('resolveLinkFileType', () => {
  it('uses the PDF signature ahead of a misleading extension and response header', () => {
    expect(
      resolveLinkFileType(Buffer.from('%PDF-1.7'), 'https://files.example/file.docx', {
        'content-type': 'application/octet-stream',
      }),
    ).toEqual({ extension: 'pdf', mimeType: 'application/pdf' })
  })

  it('rejects junk bytes even when the URL has a supported extension', () => {
    expect(
      resolveLinkFileType(Buffer.from('unknown binary bytes'), 'https://files.example/notes.docx', {
        'content-type': 'application/octet-stream',
      }),
    ).toBeNull()
  })
  it.each([
    ['docx', '[Content_Types].xml', '<Types>wordprocessingml</Types>', 'word/document.xml'],
    ['pptx', '[Content_Types].xml', '<Types>presentationml</Types>', 'ppt/presentation.xml'],
    ['xlsx', '[Content_Types].xml', '<Types>spreadsheetml</Types>', 'xl/workbook.xml'],
    ['odt', 'mimetype', 'application/vnd.oasis.opendocument.text', 'content.xml'],
    ['epub', 'mimetype', 'application/epub+zip', 'META-INF/container.xml'],
  ])(
    'recognizes %s from ZIP entries without a filename or MIME hint',
    (extension, name, value, part) => {
      const buffer = storedZip({ [name]: value, [part]: '<document/>' })
      expect(
        resolveLinkFileType(buffer, 'https://files.example/download', {
          'content-type': 'application/octet-stream',
        })?.extension,
      ).toBe(extension)
    },
  )

  it.each([
    ['https://files.example/notes.doc', {}, 'doc'],
    [
      'https://files.example/download',
      { 'content-disposition': 'attachment; filename="lecture.ppt"' },
      'ppt',
    ],
    ['https://files.example/download', { 'content-type': 'application/vnd.ms-excel' }, 'xls'],
    ['https://files.example/download', { 'content-type': 'application/octet-stream' }, undefined],
  ])('uses available hints to recognize OLE at %s (%j)', (url, headers, extension) => {
    const ole = Buffer.from('d0cf11e0a1b11ae1', 'hex')
    expect(resolveLinkFileType(ole, url, headers as Record<string, string>)?.extension).toBe(
      extension,
    )
  })

  it('uses the export hint to select XLSX only when the ZIP has matching workbook entries', () => {
    const headers = { 'content-type': 'application/octet-stream' }
    const url = 'https://docs.google.com/download'
    const entries = {
      '[Content_Types].xml': '<Types>wordprocessingml spreadsheetml</Types>',
      'word/document.xml': '<document/>',
    }

    expect(
      resolveLinkFileType(
        storedZip({ ...entries, 'xl/workbook.xml': '<workbook/>' }),
        url,
        headers,
        'xlsx',
      )?.extension,
    ).toBe('xlsx')
    expect(resolveLinkFileType(storedZip(entries), url, headers, 'xlsx')?.extension).toBe('docx')
  })
})
