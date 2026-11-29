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
})

// Minimal stored ZIP records for testing type detection without an archive-writing dependency.
function storedZip(entries: Record<string, string>) {
  const files: Buffer[] = []
  const records: Buffer[] = []
  let offset = 0
  for (const [name, contents] of Object.entries(entries)) {
    const filename = Buffer.from(name)
    const body = Buffer.from(contents)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50)
    local.writeUInt32LE(body.length, 18)
    local.writeUInt32LE(body.length, 22)
    local.writeUInt16LE(filename.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50)
    central.writeUInt32LE(body.length, 20)
    central.writeUInt32LE(body.length, 24)
    central.writeUInt16LE(filename.length, 28)
    central.writeUInt32LE(offset, 42)
    files.push(local, filename, body)
    records.push(central, filename)
    offset += local.length + filename.length + body.length
  }
  const directory = Buffer.concat(records)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(records.length / 2, 8)
  end.writeUInt16LE(records.length / 2, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...files, directory, end])
}
