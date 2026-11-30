import mammoth from 'mammoth'
import { stripUnstorableChars } from '@/common/utils/strip-unstorable-chars'
import { assertSafeZipArchive } from '@/modules/ai/extraction/archive-guard'
import { READING_DOC_VERSION } from './pdf-reading-doc'
import type { ReadingBlock, ReadingBuildResult, TextRun } from './reading-doc.types'

// Each image is stored as its own object, so cap both its size and how many a document adds.
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_IMAGES = 100
const IMAGE_SRC_PREFIX = 'reading-image:'
const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
}

export type ReadingImageAsset = { fileKey: string; contentType: string; bytes: Buffer }
export type DocxBuildResult = ReadingBuildResult & { images: ReadingImageAsset[] }

/** Detects the real type from the leading bytes; the declared type in the file is not trusted. */
function sniffImageType(bytes: Buffer): string | null {
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png'
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg'
  const head = bytes.subarray(0, 6).toString('latin1')
  if (head === 'GIF87a' || head === 'GIF89a') return 'image/gif'
  if (
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp'
  }
  return null
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name: string) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? match
    const code =
      name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10)
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff
      ? String.fromCodePoint(code)
      : match
  })
}

function attribute(attrs: string, name: string): string | undefined {
  const found = new RegExp(`\\b${name}="([^"]*)"`, 'i').exec(attrs)
  return found ? decode(found[1]) : undefined
}

function appendRun(runs: TextRun[], text: string, bold: boolean, italic: boolean) {
  const last = runs[runs.length - 1]
  if (last && !!last.bold === bold && !!last.italic === italic) {
    last.text += text
    return
  }
  runs.push({ text, ...(bold && { bold }), ...(italic && { italic }) })
}

function trimRuns(runs: TextRun[]): TextRun[] {
  const trimmed = runs.map((run) => ({ ...run }))
  while (trimmed.length > 0) {
    trimmed[0].text = trimmed[0].text.trimStart()
    if (trimmed[0].text) break
    trimmed.shift()
  }
  while (trimmed.length > 0) {
    const last = trimmed[trimmed.length - 1]
    last.text = last.text.trimEnd()
    if (last.text) break
    trimmed.pop()
  }
  return trimmed
}

const plain = (runs: TextRun[]) => runs.map((run) => run.text).join('')

/**
 * Walks the HTML mammoth produces. That HTML is well formed and limited to a few tags, so a
 * tag tokenizer is enough. Nothing from it reaches the browser: only the blocks built here.
 */
function htmlToBlocks(html: string, imageKeys: Map<number, string>): ReadingBlock[] {
  const blocks: ReadingBlock[] = []
  const pendingImages: ReadingBlock[] = []
  let runs: TextRun[] = []
  let bold = 0
  let italic = 0
  let heading: 1 | 2 | 3 | null = null
  let list: { ordered: boolean; items: TextRun[][] } | null = null
  let listDepth = 0
  // Open list items, innermost last. Nested items are flattened into the same list but keep
  // their own text, and the outer item keeps whatever follows a nested list.
  const openItems: { slot: number; runs: TextRun[] }[] = []
  let row: string[] | null = null
  let cell: TextRun[] | null = null

  const emitImages = () => blocks.push(...pendingImages.splice(0))
  const endParagraph = () => {
    const trimmed = trimRuns(runs)
    runs = []
    if (trimmed.length > 0) blocks.push({ type: 'paragraph', runs: trimmed })
    emitImages()
  }
  const endItem = () => {
    const item = openItems.pop()
    if (!item || !list) return
    list.items[item.slot] = trimRuns(item.runs)
  }
  const addText = (text: string) =>
    appendRun(cell ?? openItems[openItems.length - 1]?.runs ?? runs, text, bold > 0, italic > 0)

  const token = /<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/gi
  for (const match of html.matchAll(token)) {
    const [, closing, rawTag, attrs, text] = match
    if (text !== undefined) {
      addText(stripUnstorableChars(decode(text)))
      continue
    }
    const tag = rawTag.toLowerCase()
    const isHeading = /^h[1-6]$/.test(tag)
    if (!closing) {
      if (isHeading) {
        endParagraph()
        heading = Math.min(Number(tag[1]), 3) as 1 | 2 | 3
      } else if (tag === 'p' && openItems.length === 0 && !cell) endParagraph()
      else if (tag === 'ul' || tag === 'ol') {
        if (listDepth === 0) {
          endParagraph()
          list = { ordered: tag === 'ol', items: [] }
        }
        listDepth++
      } else if (tag === 'li') {
        if (list) openItems.push({ slot: list.items.push([]) - 1, runs: [] })
      } else if (tag === 'tr') row = []
      else if (tag === 'td' || tag === 'th') cell = []
      else if (tag === 'strong' || tag === 'b') bold++
      else if (tag === 'em' || tag === 'i') italic++
      else if (tag === 'br') addText(' ')
      else if (tag === 'img') {
        const src = attribute(attrs, 'src') ?? ''
        const fileKey = src.startsWith(IMAGE_SRC_PREFIX)
          ? imageKeys.get(Number(src.slice(IMAGE_SRC_PREFIX.length)))
          : undefined
        const alt = stripUnstorableChars(attribute(attrs, 'alt') ?? '').trim()
        if (fileKey) pendingImages.push({ type: 'image', fileKey, ...(alt && { alt }) })
      }
      continue
    }
    if (isHeading) {
      const trimmed = trimRuns(runs)
      runs = []
      if (heading && trimmed.length > 0)
        blocks.push({ type: 'heading', level: heading, text: plain(trimmed) })
      heading = null
      emitImages()
    } else if (tag === 'p') {
      if (cell) addText(' ')
      else if (openItems.length > 0) addText(' ')
      else endParagraph()
    } else if (tag === 'li') endItem()
    else if (tag === 'ul' || tag === 'ol') {
      listDepth = Math.max(0, listDepth - 1)
      if (listDepth === 0 && list) {
        while (openItems.length > 0) endItem()
        list.items = list.items.filter((item) => item.length > 0)
        if (list.items.length > 0)
          blocks.push({ type: 'list', ordered: list.ordered, items: list.items })
        list = null
        emitImages()
      }
    } else if (tag === 'td' || tag === 'th') {
      row?.push(plain(trimRuns(cell ?? [])))
      cell = null
    } else if (tag === 'tr') {
      const text = (row ?? []).filter(Boolean).join(' | ')
      row = null
      if (text) blocks.push({ type: 'paragraph', runs: [{ text }] })
      emitImages()
    } else if (tag === 'strong' || tag === 'b') bold = Math.max(0, bold - 1)
    else if (tag === 'em' || tag === 'i') italic = Math.max(0, italic - 1)
  }
  endParagraph()
  return blocks
}

export async function buildDocxReadingDoc(
  buffer: Buffer,
  fileId: string,
): Promise<DocxBuildResult> {
  // Backfill reaches here without the ingestion pass that normally runs the guard first.
  assertSafeZipArchive(buffer)

  const images: ReadingImageAsset[] = []
  const imageKeys = new Map<number, string>()
  const { value: html } = await mammoth.convertToHtml(
    { buffer },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const alt = (image as { altText?: string }).altText
        const skipped = { src: `${IMAGE_SRC_PREFIX}skipped`, alt }
        if (!(image.contentType in IMAGE_EXTENSIONS) || images.length >= MAX_IMAGES) return skipped
        const bytes = await image.readAsBuffer()
        if (bytes.length > MAX_IMAGE_BYTES || sniffImageType(bytes) !== image.contentType)
          return skipped
        const index = images.length + 1
        const fileKey = `reading/${fileId}/${index}.${IMAGE_EXTENSIONS[image.contentType]}`
        images.push({ fileKey, contentType: image.contentType, bytes })
        imageKeys.set(index, fileKey)
        return { src: `${IMAGE_SRC_PREFIX}${index}`, alt }
      }),
    },
  )

  const blocks = htmlToBlocks(html, imageKeys)
  if (!blocks.some((block) => block.type !== 'image')) return { status: 'SCANNED', images: [] }
  return {
    status: 'READY',
    doc: { version: READING_DOC_VERSION, source: 'docx', blocks },
    images,
  }
}
