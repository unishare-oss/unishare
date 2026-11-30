import { Logger } from '@nestjs/common'
import type {
  PDFDocumentLoadingTask,
  PDFPageProxy,
  TextItem,
} from 'pdfjs-dist/types/src/display/api'
import { stripUnstorableChars } from '@/common/utils/strip-unstorable-chars'
import type { ReadingBlock, ReadingBuildResult } from './reading-doc.types'

// Rebuild persisted documents when the block-building rules change.
export const READING_DOC_VERSION = 4
// Reject long documents before reading their pages.
const MAX_PAGES = 300
// Consider the top and bottom tenth of each page for repeated running text.
const MARGIN_BAND_SHARE = 0.1
// Round to half points so small transform differences don't create separate font sizes.
const FONT_SIZE_STEP_PT = 0.5
// Give small fonts a minimum baseline tolerance of two PDF points.
const MIN_SAME_LINE_TOLERANCE_PT = 2
// Scale the same-line baseline tolerance for larger fonts.
const SAME_LINE_TOLERANCE_RATIO = 0.3
// Insert a word space when neighbouring items are separated by this share of the font size.
const WORD_GAP_RATIO = 0.15
// Accept clearly oversized headings even when the font has no bold metadata.
const MIN_HEADING_SIZE_RATIO = 1.25
// Keep separate cells on nearly the same baseline out of wrapped headings.
const MIN_WRAPPED_HEADING_GAP_RATIO = 0.65
// Join wrapped heading lines within this multiple of their shared font size.
const HEADING_LINE_GAP_RATIO = 1.35
// Treat body lines within this multiple of their font size as consecutive.
const PARAGRAPH_GAP_RATIO = 1.65
// A running line must appear on at least two different pages.
const MIN_REPEATED_LINE_PAGES = 2
// Require running lines to occur on at least half of the document's pages.
const REPEATED_LINE_PAGE_SHARE = 0.5
// Map qualifying font sizes from largest to smallest, saturating at the final level.
const HEADING_LEVEL_LADDER = [1, 2, 3] as const
// Tolerate tiny floating-point deviations from a horizontal text baseline.
const HORIZONTAL_ROTATION_TOLERANCE = 0.001
// Split widely separated items on one baseline into separate lines.
const MAX_INLINE_GAP_RATIO = 4
// Require bold to cover most of a line so inline emphasis cannot promote the entire line.
const MIN_BOLD_CHARACTER_SHARE = 0.85
// Limit bold heading candidates to short standalone text.
const MAX_BOLD_HEADING_CHARACTERS = 96
// Distinguish block boundaries from the roughly one-font-size leading of body text.
const HEADING_BLOCK_GAP_RATIO = 1.15
// Repetition anywhere in the document disqualifies a label from heading detection.
const MAX_HEADING_TEXT_OCCURRENCES = 2
// Treat lines of fewer than three words as possible diagram labels.
const MAX_SCATTERED_LABEL_WORDS = 2
// Nearby short lines can form a single diagram region.
const MAX_SCATTERED_LINE_GAP_PT = 24
// Ignore jumps between fragments on the same row, such as an author byline.
const MIN_SCATTERED_BASELINE_STEP_PT = 5
// An abrupt horizontal displacement helps distinguish labels from text or a list.
const MIN_SCATTERED_X_JUMP_PT = 64
// Require several labels before discarding a region.
const MIN_SCATTERED_LABEL_LINES = 5
// Require several horizontal jumps so a short heading and one offset line are kept.
const MIN_SCATTERED_X_JUMPS = 3
// Require multiple aligned columns to preserve a short-text table.
const MIN_TABLE_COLUMNS = 2
// Allow slight horizontal drift when matching cells across rows.
const TABLE_COLUMN_TOLERANCE_PT = 4
// Operator lists resolve font objects; the text builder never needs image pixels.
const MAX_OPERATOR_LIST_IMAGE_PIXELS = 0
// Nimbus Roman No9 L uses the Medium (-Medi) face for bold in some TeX PDFs.
const BOLD_FONT_NAME = /bold|black|heavy|[-_]bd(?:mt)?$|(?:^|[+_-])cmbx|nimbusrom[^+]*-medi/i
const LIST_START = /^(?:(\d+[.)])|[•◦▪●‣–-])\s+(.+)$/
const logger = new Logger(buildPdfReadingDoc.name)

type Line = {
  text: string
  x: number
  y: number
  size: number
  boldCharacters: number
  margin?: 'top' | 'bottom'
}

type FontMetadata = { name?: string; bold?: boolean; black?: boolean }

export async function buildPdfReadingDoc(buffer: Buffer): Promise<ReadingBuildResult> {
  // Keep the same Node require(esm) path as exam-timetable-layout.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pdfjs = require('pdfjs-dist/legacy/build/pdf.mjs') as {
    AnnotationMode: { DISABLE: number }
    getDocument(options: { data: Uint8Array; maxImageSize: number }): PDFDocumentLoadingTask
  }
  const loading = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    maxImageSize: MAX_OPERATOR_LIST_IMAGE_PIXELS,
  })
  try {
    const document = await loading.promise
    if (document.numPages > MAX_PAGES) return { status: 'TOO_LONG' }

    const pages: Line[][] = []
    const boldFonts = new Map<string, boolean>()
    let loggedFontFallback = false
    const reportFontFallback = () => {
      if (loggedFontFallback) return
      loggedFontFallback = true
      logger.debug(
        'Could not load a PDF operator list for font metadata. Falling back to font names.',
      )
    }
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number)
      try {
        const content = await page.getTextContent()
        const items = content.items.filter(
          (item): item is TextItem => 'str' in item && isHorizontal(item),
        )
        await resolveBoldFonts(
          page,
          items,
          boldFonts,
          pdfjs.AnnotationMode.DISABLE,
          reportFontFallback,
        )
        pages.push(withoutScatteredLabels(readLines(items, page.view, boldFonts)))
      } finally {
        page.cleanup()
      }
    }

    const repeatedMargins = findRepeatedMargins(pages)
    const bodyPages = pages.map((lines) =>
      lines.filter((line) => !repeatedMargins.has(marginKey(line))),
    )
    const levels = detectHeadings(bodyPages)
    const blocks = bodyPages.flatMap((lines, index) => groupBlocks(lines, index + 1, levels))
    if (blocks.length === 0) return { status: 'SCANNED' }
    return { status: 'READY', doc: { version: READING_DOC_VERSION, source: 'pdf', blocks } }
  } finally {
    await loading.destroy()
  }
}

function isHorizontal(item: TextItem): boolean {
  const [a, b, , d] = item.transform
  return a > 0 && d > 0 && Math.abs(b) <= a * HORIZONTAL_ROTATION_TOLERANCE
}

async function resolveBoldFonts(
  page: PDFPageProxy,
  items: TextItem[],
  cache: Map<string, boolean>,
  annotationMode: number,
  reportFontFallback: () => void,
): Promise<void> {
  const uncached = new Set(
    items
      .filter((item) => item.str.trim() && !cache.has(item.fontName))
      .map((item) => item.fontName),
  )
  if ([...uncached].some((name) => !page.commonObjs.has(name))) {
    // Text extraction alone does not populate commonObjs. Keep the text if metadata fails.
    await page.getOperatorList({ annotationMode }).catch(reportFontFallback)
  }
  for (const name of uncached) {
    const font = page.commonObjs.has(name)
      ? (page.commonObjs.get(name) as FontMetadata | null)
      : null
    const bold = font?.bold || font?.black || BOLD_FONT_NAME.test(font?.name ?? name)
    cache.set(name, bold)
  }
}

function readLines(items: TextItem[], view: number[], boldFonts: Map<string, boolean>): Line[] {
  const [, bottom, , top] = view
  const marginHeight = (top - bottom) * MARGIN_BAND_SHARE
  const lines: Line[] = []
  let line: Line | undefined
  let right = 0
  let ended = false
  for (const item of items) {
    const [, , c, d, x, y] = item.transform
    const size = Math.round(Math.hypot(c, d) / FONT_SIZE_STEP_PT) * FONT_SIZE_STEP_PT
    const text = stripUnstorableChars(item.str)
    const trimmed = text.trim()
    if (trimmed) {
      if (
        !line ||
        ended ||
        x - right > size * MAX_INLINE_GAP_RATIO ||
        Math.abs(y - line.y) >
          Math.max(
            MIN_SAME_LINE_TOLERANCE_PT,
            Math.min(size, line.size) * SAME_LINE_TOLERANCE_RATIO,
          )
      ) {
        const margin =
          top - y < marginHeight ? 'top' : y - bottom < marginHeight ? 'bottom' : undefined
        line = { text: '', x, y, size, margin, boldCharacters: 0 }
        lines.push(line)
      } else if (
        x - right > size * WORD_GAP_RATIO &&
        !line.text.endsWith(' ') &&
        !text.startsWith(' ')
      ) {
        line.text += ' '
      }
      line.text += text
      if (boldFonts.get(item.fontName)) line.boldCharacters += trimmed.length
      line.size = Math.max(line.size, size)
      right = x + item.width
      ended = false
    } else if (line && !ended && text) {
      line.text += ' '
    }
    ended ||= item.hasEOL
  }
  for (const line of lines) line.text = line.text.replace(/\s+/g, ' ').trim()
  return lines.sort((a, b) => b.y - a.y || a.x - b.x)
}

function hasRepeatedColumns(lines: Line[]): boolean {
  let previousRow: Line[] = []
  let row: Line[] = []
  const matchesPreviousRow = () =>
    row.length >= MIN_TABLE_COLUMNS &&
    row.length === previousRow.length &&
    row.every((cell, index) => Math.abs(cell.x - previousRow[index].x) <= TABLE_COLUMN_TOLERANCE_PT)

  for (const cell of lines) {
    // Lines are in reading order. A return to the left starts the next row.
    const previousCell = row[row.length - 1]
    if (previousCell && cell.x <= previousCell.x) {
      if (matchesPreviousRow()) return true
      previousRow = row
      row = []
    }
    row.push(cell)
  }
  return matchesPreviousRow()
}

function withoutScatteredLabels(lines: Line[]): Line[] {
  const kept: Line[] = []
  let shortRun: Line[] = []
  let jumps = 0
  const flush = () => {
    if (
      shortRun.length < MIN_SCATTERED_LABEL_LINES ||
      jumps < MIN_SCATTERED_X_JUMPS ||
      hasRepeatedColumns(shortRun)
    ) {
      kept.push(...shortRun)
    }
    shortRun = []
    jumps = 0
  }
  for (const line of lines) {
    if (line.text.split(' ').length > MAX_SCATTERED_LABEL_WORDS) {
      flush()
      kept.push(line)
      continue
    }
    const previous = shortRun[shortRun.length - 1]
    if (previous && previous.y - line.y > MAX_SCATTERED_LINE_GAP_PT) {
      flush()
    } else if (
      previous &&
      previous.y - line.y >= MIN_SCATTERED_BASELINE_STEP_PT &&
      Math.abs(previous.x - line.x) >= MIN_SCATTERED_X_JUMP_PT
    ) {
      jumps++
    }
    shortRun.push(line)
  }
  flush()
  return kept
}

function marginKey(line: Line): string {
  if (!line.margin) return ''
  const text = /^(?:page\s+)?\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(line.text) ? '#' : line.text
  return `${line.margin}:${text}`
}

function findRepeatedMargins(pages: Line[][]): Set<string> {
  const counts = new Map<string, number>()
  for (const lines of pages) {
    for (const key of new Set(lines.map(marginKey))) {
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  return new Set(
    [...counts]
      .filter(
        ([, count]) =>
          count >= MIN_REPEATED_LINE_PAGES && count >= pages.length * REPEATED_LINE_PAGE_SHARE,
      )
      .map(([key]) => key),
  )
}

type HeadingLevel = (typeof HEADING_LEVEL_LADDER)[number]

function fitsWrappedHeading(previous: Line, line: Line): boolean {
  const gap = previous.y - line.y
  return (
    previous.size === line.size &&
    gap >= line.size * MIN_WRAPPED_HEADING_GAP_RATIO &&
    gap <= line.size * HEADING_LINE_GAP_RATIO
  )
}

function isShortBold(line: Line): boolean {
  return (
    line.text.length <= MAX_BOLD_HEADING_CHARACTERS &&
    line.boldCharacters >= line.text.length * MIN_BOLD_CHARACTER_SHARE
  )
}

function isRepeatedLabel(line: Line, occurrences: ReadonlyMap<string, number>): boolean {
  return (occurrences.get(line.text) ?? 0) > MAX_HEADING_TEXT_OCCURRENCES
}

function detectHeadings(pages: Line[][]): Map<Line, HeadingLevel> {
  const charactersBySize = new Map<number, number>()
  const occurrences = new Map<string, number>()
  for (const lines of pages) {
    for (const { size, text } of lines) {
      charactersBySize.set(size, (charactersBySize.get(size) ?? 0) + text.length)
      occurrences.set(text, (occurrences.get(text) ?? 0) + 1)
    }
  }
  const bodySize = [...charactersBySize].reduce(
    (body, [size, count]) => (count > (charactersBySize.get(body) ?? 0) ? size : body),
    0,
  )

  const candidates = new Set<Line>()
  for (const lines of pages) {
    // Oversized repeated labels should not hide nearby headings, but repeated body
    // lines still define paragraph boundaries.
    const context = lines.filter(
      (line) => line.size <= bodySize || !isRepeatedLabel(line, occurrences),
    )
    for (const [index, line] of context.entries()) {
      if (isRepeatedLabel(line, occurrences)) continue
      if (line.size > bodySize && line.size >= bodySize * MIN_HEADING_SIZE_RATIO) {
        candidates.add(line)
        continue
      }
      if (line.size < bodySize || !isShortBold(line)) continue

      const previous = context[index - 1]
      const next = context[index + 1]
      const blockGap = line.size * HEADING_BLOCK_GAP_RATIO
      const startsBlock = !previous || previous.y - line.y > blockGap
      const continuesHeading =
        previous && candidates.has(previous) && fitsWrappedHeading(previous, line)
      const endsBlock =
        !next || line.y - next.y > blockGap || (isShortBold(next) && fitsWrappedHeading(line, next))
      if ((startsBlock || continuesHeading) && endsBlock) candidates.add(line)
    }
  }

  const sizes = [...new Set([...candidates].map(({ size }) => size))]
    .filter((size) => size > bodySize)
    .sort((a, b) => b - a)
  const lastLevel = HEADING_LEVEL_LADDER.length - 1
  const sizeLevels = new Map(
    sizes.map((size, index) => [size, HEADING_LEVEL_LADDER[Math.min(index, lastLevel)]]),
  )
  return new Map(
    [...candidates].map((line) => [
      line,
      sizeLevels.get(line.size) ?? HEADING_LEVEL_LADDER[lastLevel],
    ]),
  )
}

function groupBlocks(lines: Line[], page: number, levels: Map<Line, HeadingLevel>): ReadingBlock[] {
  const blocks: ReadingBlock[] = []
  let previous: Line | undefined
  for (const line of lines) {
    const last = blocks[blocks.length - 1]
    const close =
      previous && previous.y - line.y <= Math.max(previous.size, line.size) * PARAGRAPH_GAP_RATIO
    const level = levels.get(line)
    const marker = LIST_START.exec(line.text)
    if (level) {
      if (
        last?.type === 'heading' &&
        last.level === level &&
        previous &&
        fitsWrappedHeading(previous, line)
      ) {
        last.text += ' ' + line.text
      } else {
        blocks.push({ type: 'heading', level, text: line.text, page })
      }
    } else if (marker) {
      const ordered = Boolean(marker[1])
      const item = [{ text: marker[2] }]
      if (close && last?.type === 'list' && last.ordered === ordered) last.items.push(item)
      else blocks.push({ type: 'list', ordered, items: [item], page })
    } else if (close && last?.type === 'paragraph') {
      last.runs[0].text += ' ' + line.text
    } else {
      blocks.push({ type: 'paragraph', runs: [{ text: line.text }], page })
    }
    previous = line
  }
  return blocks
}
