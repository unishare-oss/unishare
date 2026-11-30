import type { PDFOperatorList, TextItem } from 'pdfjs-dist/types/src/display/api'
import type { ReadingBlock } from './reading-doc.types'

type Bounds = [left: number, bottom: number, right: number, top: number]
type Matrix = readonly [number, number, number, number, number, number]
type Figure = Extract<ReadingBlock, { type: 'figure' }>
type Operators = typeof import('pdfjs-dist').OPS

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]
const MERGE_GAP_PT = 8
const MIN_FIGURE_SIDE_PT = 16
const MIN_CAPTION_GAP_PT = 32
const MAX_FIGURE_PAGE_SHARE = 0.6
const FALLBACK_PAGE_MARGIN_SHARE = 0.05
const FALLBACK_COLUMN_MARGIN_SHARE = 0.1
const MIN_RELIABLE_COLUMN_SHARE = 0.5
const TEXT_DESCENT_SHARE = 0.25
const FIGURE_CAPTION = /^(Figure|Fig\.|Table|Chart|Diagram)\s*\d+[.:]/i

type TextLine = { text: string; x: number; right: number; y: number; size: number }
type TextOrigin = { x: number; y: number; text: string }

function multiply([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix {
  return [
    a * g + c * h,
    b * g + d * h,
    a * i + c * j,
    b * i + d * j,
    a * k + c * l + e,
    b * k + d * l + f,
  ]
}

function transformBounds([x, y, right, top]: Bounds, [a, b, c, d, e, f]: Matrix): Bounds {
  const xs = [
    a * x + c * y + e,
    a * right + c * y + e,
    a * x + c * top + e,
    a * right + c * top + e,
  ]
  const ys = [
    b * x + d * y + f,
    b * right + d * y + f,
    b * x + d * top + f,
    b * right + d * top + f,
  ]
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

function intersect(a: Bounds, b: Bounds): Bounds {
  return [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]
}

function nearby(a: Bounds, b: Bounds): boolean {
  return (
    a[0] <= b[2] + MERGE_GAP_PT &&
    b[0] <= a[2] + MERGE_GAP_PT &&
    a[1] <= b[3] + MERGE_GAP_PT &&
    b[1] <= a[3] + MERGE_GAP_PT
  )
}

function union(a: Bounds, b: Bounds): Bounds {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]
}

function overlaps(a: Bounds, b: Bounds): boolean {
  return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
}

function mergeRegion(regions: Bounds[], bounds: Bounds, deadline: number) {
  for (let index = regions.length - 1; index >= 0; index--) {
    if (performance.now() >= deadline) return
    const other = regions[index]
    if (!nearby(bounds, other)) continue
    bounds = union(bounds, other)
    regions.splice(index, 1)
    // The enlarged rectangle may now connect a region we already checked.
    index = regions.length
  }
  regions.push(bounds)
}

function scanOperators(
  list: PDFOperatorList,
  ops: Operators,
  pageBounds: Bounds,
  areaLimit: number,
  deadline: number,
) {
  const regions: Bounds[] = []
  const clippedText: TextOrigin[] = []
  let graphics = { matrix: IDENTITY, clip: pageBounds, mask: false, fontSize: 0 }
  const stack: (typeof graphics)[] = []
  let clipNextPath = false
  const addRegion = (bounds: Bounds) => {
    const clipped = intersect(bounds, graphics.clip)
    const width = clipped[2] - clipped[0]
    const height = clipped[3] - clipped[1]
    // Exclude page-sized backgrounds before they can absorb nearby drawings.
    if (
      graphics.mask ||
      !clipped.every(Number.isFinite) ||
      width < 0 ||
      height < 0 ||
      width * height > areaLimit
    )
      return
    mergeRegion(regions, clipped, deadline)
  }

  for (let index = 0; index < list.fnArray.length; index++) {
    if (performance.now() >= deadline) return { regions: [], clippedText: [] }
    const args = list.argsArray[index]
    switch (list.fnArray[index]) {
      case ops.save:
        stack.push(graphics)
        break
      case ops.paintFormXObjectBegin: {
        stack.push(graphics)
        const [transform, bbox] = args as [Matrix | null, Bounds | null]
        const matrix = transform ? multiply(graphics.matrix, transform) : graphics.matrix
        const clip = bbox ? intersect(graphics.clip, transformBounds(bbox, matrix)) : graphics.clip
        graphics = { ...graphics, matrix, clip }
        break
      }
      case ops.beginGroup: {
        stack.push(graphics)
        const [{ bbox, matrix, smask }] = args as [
          { bbox: Bounds; matrix?: Matrix; smask?: unknown },
        ]
        const clip = intersect(
          graphics.clip,
          transformBounds(bbox, matrix ? multiply(graphics.matrix, matrix) : graphics.matrix),
        )
        graphics = { ...graphics, clip, mask: graphics.mask || Boolean(smask) }
        break
      }
      case ops.restore:
      case ops.paintFormXObjectEnd:
      case ops.endGroup:
        graphics = stack.pop() ?? graphics
        break
      case ops.transform:
        graphics = { ...graphics, matrix: multiply(graphics.matrix, args as Matrix) }
        break
      case ops.clip:
      case ops.eoClip:
        clipNextPath = true
        break
      case ops.constructPath: {
        // PDF.js emits the paint operation, packed path and path extents together.
        const [paint, , bbox] = args as [number, unknown, Bounds | null]
        if (bbox) {
          const bounds = transformBounds(bbox, graphics.matrix)
          if (paint !== ops.endPath) addRegion(bounds)
          if (clipNextPath) graphics = { ...graphics, clip: intersect(graphics.clip, bounds) }
        }
        clipNextPath = false
        break
      }
      case ops.shadingFill:
        addRegion(graphics.clip)
        break
      case ops.setFont:
        graphics = { ...graphics, fontSize: Math.abs(args[1] as number) }
        break
      case ops.setTextMatrix: {
        // Text extraction can report chart labels outside a form's clipping box.
        // Match only text drawn directly at this matrix, before any text movement.
        if (list.fnArray[index + 1] !== ops.showText) break
        const [matrix] = args as [Matrix]
        const [a, b, , d, x, y] = multiply(graphics.matrix, matrix)
        const height = d * graphics.fontSize
        if (
          a > 0 &&
          height > 0 &&
          Math.abs(b) <= a * 0.001 &&
          (y - height * TEXT_DESCENT_SHARE > graphics.clip[3] || y + height < graphics.clip[1])
        ) {
          const [glyphs] = list.argsArray[index + 1] as [Array<number | { unicode: string } | null>]
          const text = glyphs
            .map((glyph) => (typeof glyph === 'number' ? '' : (glyph?.unicode ?? '')))
            .join('')
            .replace(/\s+/g, ' ')
            .trim()
          if (text) clippedText.push({ x, y, text })
        }
        break
      }
    }
  }
  return { regions, clippedText }
}

function lineBounds(line: TextLine): Bounds {
  return [line.x, line.y - line.size * TEXT_DESCENT_SHARE, line.right, line.y + line.size]
}

function captionColumn(lines: TextLine[], caption: TextLine, view: Bounds): [number, number] {
  const [left, , right] = view
  const width = right - left
  const captionBox = lineBounds(caption)
  let columnLeft = captionBox[0]
  let columnRight = captionBox[2]
  for (const line of lines) {
    // Lines beginning in the same column supply its width, including wrapped captions.
    if (Math.abs(line.x - caption.x) > Math.max(16, caption.size * 2)) continue
    columnLeft = Math.min(columnLeft, line.x)
    columnRight = Math.max(columnRight, line.right)
  }
  const hasAnotherColumn = lines.some(
    (line) =>
      line.right - line.x >= width * 0.2 &&
      (line.x >= columnRight + MIN_FIGURE_SIDE_PT || line.right <= columnLeft - MIN_FIGURE_SIDE_PT),
  )
  if (columnRight - columnLeft < width * MIN_RELIABLE_COLUMN_SHARE && !hasAnotherColumn) {
    // A sparse page with a centered caption may have no body lines to size the column.
    const margin = width * FALLBACK_COLUMN_MARGIN_SHARE
    return [Math.min(columnLeft, left + margin), Math.max(columnRight, right - margin)]
  }
  return [Math.max(left, columnLeft), Math.min(right, columnRight)]
}

function captionBands(
  lines: TextLine[],
  view: Bounds,
  vectors: Bounds[],
  fits: (bounds: Bounds, minHeight: number) => boolean,
  deadline: number,
): Bounds[] {
  const result: Bounds[] = []
  const margin = (view[3] - view[1]) * FALLBACK_PAGE_MARGIN_SHARE
  for (const [index, caption] of lines.entries()) {
    if (performance.now() >= deadline) return []
    const match = FIGURE_CAPTION.exec(caption.text)
    if (!match) continue

    const [left, right] = captionColumn(lines, caption, view)
    const [, captionBottom, , captionTop] = lineBounds(caption)
    let top: number | undefined
    // Respect the nearest text in the column, including short prose and headings.
    for (const line of lines.slice(0, index)) {
      const [x, bottom, end, textTop] = lineBounds(line)
      if (end > left && x < right && textTop > captionTop) top = Math.min(top ?? view[3], bottom)
    }
    const above: Bounds = [left, captionTop, right, top ?? view[3] - margin]

    if (match[1].toLowerCase() === 'table') {
      let bottomOfCaption = captionBottom
      let belowText = view[1] + margin
      for (const line of lines.slice(index + 1)) {
        const [x, bottom, end, textTop] = lineBounds(line)
        if (end <= left || x >= right) continue
        // Skip wrapped caption lines, but stop before the following block.
        if (
          Math.abs(x - caption.x) <= caption.size &&
          bottomOfCaption - textTop <= caption.size / 2 &&
          !FIGURE_CAPTION.test(line.text)
        ) {
          bottomOfCaption = Math.min(bottomOfCaption, bottom)
          continue
        }
        belowText = Math.max(belowText, textTop)
        break
      }
      const below: Bounds = [left, belowText, right, bottomOfCaption]
      const contentAbove = vectors.some((box) => overlaps(above, box))
      const contentBelow = vectors.some((box) => overlaps(below, box))
      const largerGapBelow = below[3] - below[1] >= above[3] - above[1]
      if (
        fits(below, MIN_CAPTION_GAP_PT) &&
        (contentBelow || (!contentAbove && (!fits(above, MIN_CAPTION_GAP_PT) || largerGapBelow)))
      ) {
        result.push(below)
        continue
      }
    }
    if (fits(above, MIN_CAPTION_GAP_PT)) result.push(above)
  }
  return result
}

export function readFigures(
  list: PDFOperatorList | undefined,
  ops: Operators | undefined,
  view: number[],
  page: number,
  lines: TextLine[],
  items: TextItem[],
  deadline: number,
): Figure[] {
  if (performance.now() >= deadline) return []
  const pageBounds = view as Bounds
  const pageArea = (view[2] - view[0]) * (view[3] - view[1])
  const areaLimit = pageArea * MAX_FIGURE_PAGE_SHARE
  const { regions, clippedText } =
    list && ops
      ? scanOperators(list, ops, pageBounds, areaLimit, deadline)
      : { regions: [], clippedText: [] }
  const visibleLines = lines.filter(
    (line) =>
      !clippedText.some(
        (origin) =>
          line.text === origin.text &&
          Math.abs(line.x - origin.x) < 1 &&
          Math.abs(line.y - origin.y) < 1,
      ),
  )
  const lineBoxes = visibleLines.map(lineBounds)
  const textBoxes = [...lineBoxes]
  for (const item of items) {
    if (performance.now() >= deadline) return []
    const [a, b, , d] = item.transform
    const baselineScale = Math.hypot(a, b)
    if (!item.str.trim() || !baselineScale || (a > 0 && d > 0 && Math.abs(b) <= a * 0.001)) continue
    textBoxes.push(
      transformBounds(
        [0, -TEXT_DESCENT_SHARE, item.width / baselineScale, 1],
        item.transform as unknown as Matrix,
      ),
    )
  }

  const fits = ([x, y, right, top]: Bounds, minHeight: number) => {
    const width = right - x
    const height = top - y
    return width >= MIN_FIGURE_SIDE_PT && height >= minHeight && width * height <= areaLimit
  }
  const vectors = regions.filter(
    (box) => fits(box, MIN_FIGURE_SIDE_PT) && !textBoxes.some((text) => overlaps(box, text)),
  )
  const bands = captionBands(visibleLines, pageBounds, vectors, fits, deadline)
  const figures: Bounds[] = []
  for (const band of bands) {
    if (performance.now() >= deadline) return []
    if (lineBoxes.some((text) => overlaps(band, text))) continue
    let merged = band
    for (let index = vectors.length - 1; index >= 0; index--) {
      const vector = vectors[index]
      if (!overlaps(band, vector)) continue
      const combined = union(merged, vector)
      if (!fits(combined, MIN_CAPTION_GAP_PT) || lineBoxes.some((text) => overlaps(combined, text)))
        continue
      merged = combined
      vectors.splice(index, 1)
    }
    figures.push(merged)
  }
  if (performance.now() >= deadline) return []
  return [...vectors, ...figures].map(([x, y, right, top]) => ({
    type: 'figure',
    page,
    box: [x, y, right - x, top - y],
  }))
}
