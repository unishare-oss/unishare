import { readZipDirectory, readZipEntry } from '@/modules/ai/extraction/zip-directory'

type ResolvedFileType = { extension: string; mimeType: string }
const LINK_FILE_TYPES: Record<string, ResolvedFileType> = {
  pdf: { extension: 'pdf', mimeType: 'application/pdf' },
  doc: { extension: 'doc', mimeType: 'application/msword' },
  docx: {
    extension: 'docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  ppt: { extension: 'ppt', mimeType: 'application/vnd.ms-powerpoint' },
  pptx: {
    extension: 'pptx',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  xls: { extension: 'xls', mimeType: 'application/vnd.ms-excel' },
  xlsx: {
    extension: 'xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  odt: { extension: 'odt', mimeType: 'application/vnd.oasis.opendocument.text' },
  odp: { extension: 'odp', mimeType: 'application/vnd.oasis.opendocument.presentation' },
  ods: { extension: 'ods', mimeType: 'application/vnd.oasis.opendocument.spreadsheet' },
  epub: { extension: 'epub', mimeType: 'application/epub+zip' },
  png: { extension: 'png', mimeType: 'image/png' },
  jpg: { extension: 'jpg', mimeType: 'image/jpeg' },
  gif: { extension: 'gif', mimeType: 'image/gif' },
  webp: { extension: 'webp', mimeType: 'image/webp' },
}

const OLE_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])

/** Magic bytes establish a supported file; metadata only resolves its ambiguous subtype. */
export function resolveLinkFileType(
  buffer: Buffer,
  url: string,
  headers: Record<string, string>,
  extensionHint?: string,
): ResolvedFileType | null {
  if (buffer.subarray(0, 4).toString() === '%PDF') return LINK_FILE_TYPES.pdf
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return LINK_FILE_TYPES.png
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return LINK_FILE_TYPES.jpg
  if (/^GIF8[79]a$/.test(buffer.subarray(0, 6).toString())) return LINK_FILE_TYPES.gif
  if (buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP')
    return LINK_FILE_TYPES.webp

  const hint = fileTypeHint(url, headers)
  if (buffer.subarray(0, 8).equals(OLE_MAGIC)) {
    const hinted = hint?.extension
    if (hinted && ['doc', 'ppt', 'xls'].includes(hinted)) return LINK_FILE_TYPES[hinted]
    const header = mimeExtension(headers['content-type'])
    return header && ['doc', 'ppt', 'xls'].includes(header) ? LINK_FILE_TYPES[header] : null
  }
  if (!buffer.subarray(0, 4).equals(Buffer.from('PK\x03\x04'))) return null

  try {
    const entries = readZipDirectory(buffer)
    const names = new Set(entries.map((entry) => entry.name))
    const mimeEntry = entries.find((entry) => entry.name === 'mimetype')
    if (mimeEntry) {
      const mime = readZipEntry(buffer, mimeEntry, 256).toString()
      const known = Object.values(LINK_FILE_TYPES).find((type) => type.mimeType === mime)
      if (known && ['epub', 'odt', 'odp', 'ods'].includes(known.extension)) return known
    }
    const contentTypesEntry = entries.find((entry) => entry.name === '[Content_Types].xml')
    if (contentTypesEntry) {
      const contentTypes = readZipEntry(buffer, contentTypesEntry, 64 * 1024).toString()
      const isXlsx = contentTypes.includes('spreadsheetml') && names.has('xl/workbook.xml')
      if (extensionHint === 'xlsx' && isXlsx) return LINK_FILE_TYPES.xlsx
      if (contentTypes.includes('wordprocessingml') && names.has('word/document.xml'))
        return LINK_FILE_TYPES.docx
      if (contentTypes.includes('presentationml') && names.has('ppt/presentation.xml'))
        return LINK_FILE_TYPES.pptx
      if (isXlsx) return LINK_FILE_TYPES.xlsx
    }
  } catch {
    return null
  }
  return null
}

function fileTypeHint(url: string, headers: Record<string, string>): ResolvedFileType | null {
  const extension = extensionFrom(url) ?? extensionFrom(headers['content-disposition'] ?? '')
  if (extension && LINK_FILE_TYPES[extension]) return LINK_FILE_TYPES[extension]
  const mime = mimeExtension(headers['content-type'])
  return mime ? LINK_FILE_TYPES[mime] : null
}

function mimeExtension(value: string | undefined): string | null {
  const mime = value?.split(';')[0].trim().toLowerCase()
  return Object.values(LINK_FILE_TYPES).find((type) => type.mimeType === mime)?.extension ?? null
}

function extensionFrom(value: string): string | null {
  try {
    let path = value
    if (/^attachment\s*;/i.test(value)) {
      const disposition = value.match(/filename\*?\s*=\s*(?:UTF-8'')?"?([^";]+)/i)?.[1]
      if (!disposition) return null
      path = decodeURIComponent(disposition.trim())
    } else if (value.includes('://')) {
      path = new URL(value).pathname
    }
    const match = path.match(/\.([a-z0-9]+)$/i)
    return match?.[1].toLowerCase() ?? null
  } catch {
    return null
  }
}
