import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useSharedPdfEngine } from '@/components/shared/pdf-viewer/pdf-engine-provider'
import type { PdfDocumentObject, PdfEngine } from '@embedpdf/models'
import type { ReadingFigureEntity } from '@/src/lib/api/generated/unishareAPI.schemas'

type FigurePdf = { engine: PdfEngine<Blob>; document: PdfDocumentObject }
type FigureActions = {
  pdf: FigurePdf | undefined
  onVisible: () => void
  onOpenOriginal?: (page: number) => void
}

const FigureContext = createContext<FigureActions | null>(null)
const MAX_RENDER_EDGE_PX = 1600
let nextFigureDocumentId = 0

function FigureDocument({
  fileId,
  loadOriginal,
  onReady,
}: {
  fileId: string
  loadOriginal: (fileId: string, signal: AbortSignal) => Promise<string>
  onReady: (pdf: FigurePdf) => void
}) {
  const engine = useSharedPdfEngine()

  useEffect(() => {
    if (!engine) return
    const controller = new AbortController()
    const { signal } = controller

    const id = `reading-figure-${nextFigureDocumentId++}`
    let document: PdfDocumentObject | undefined

    async function open(pdfEngine: PdfEngine<Blob>) {
      const url = await loadOriginal(fileId, signal)
      signal.throwIfAborted()
      document = await pdfEngine
        .openDocumentUrl({ id, url }, { normalizeRotation: true })
        .toPromise()
      if (signal.aborted) {
        await pdfEngine.closeDocument(document).toPromise()
      } else {
        onReady({ engine: pdfEngine, document })
      }
    }
    // Keep the figure button available when the original cannot be cropped.
    void open(engine).catch(() => {})
    return () => {
      controller.abort()
      if (document)
        void engine
          .closeDocument(document)
          .toPromise()
          .catch(() => {})
    }
  }, [engine, fileId, loadOriginal, onReady])

  return null
}

export function ReadingFigureGroup({
  fileId,
  loadOriginal,
  onOpenOriginal,
  children,
}: {
  fileId: string
  loadOriginal: (fileId: string, signal: AbortSignal) => Promise<string>
  onOpenOriginal?: (page: number) => void
  children: ReactNode
}) {
  const [requested, setRequested] = useState(false)
  const [pdf, setPdf] = useState<FigurePdf>()
  const onVisible = useCallback(() => setRequested(true), [])
  return (
    <FigureContext.Provider value={{ pdf, onVisible, onOpenOriginal }}>
      {children}
      {requested && <FigureDocument fileId={fileId} loadOriginal={loadOriginal} onReady={setPdf} />}
    </FigureContext.Provider>
  )
}

export function ReadingFigure({ block }: { block: ReadingFigureEntity }) {
  const actions = useContext(FigureContext)
  const [x, y, width, height] = block.box
  const valid = block.box.every(Number.isFinite) && width > 0 && height > 0
  const button = useRef<HTMLButtonElement>(null)
  const [visible, setVisible] = useState(false)
  const [url, setUrl] = useState<string>()

  useEffect(() => {
    const element = button.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true)
        observer.disconnect()
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [valid])

  const onVisible = actions?.onVisible
  useEffect(() => {
    if (visible) onVisible?.()
  }, [visible, onVisible])

  const pdf = actions?.pdf
  const pageNumber = block.page
  useEffect(() => {
    if (!visible || !pdf || !valid) return
    const page = pdf.document.pages[pageNumber - 1]
    if (!page) return
    const boxes = page.boxes
    const left = boxes ? Math.max(boxes.crop.left, boxes.media.left) : 0
    const top = boxes ? Math.min(boxes.crop.top, boxes.media.top) : page.size.height
    const displayWidth = button.current?.clientWidth || width
    const scaleFactor = Math.min(
      (displayWidth * window.devicePixelRatio) / width,
      MAX_RENDER_EDGE_PX / Math.max(width, height),
    )
    const task = pdf.engine.renderPageRect(
      pdf.document,
      page,
      {
        origin: { x: x - left, y: top - y - height },
        size: { width, height },
      },
      { scaleFactor },
    )

    let disposed = false
    let objectUrl: string | undefined
    void task
      .toPromise()
      .then((blob) => {
        if (disposed) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => {})
    return () => {
      disposed = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [pdf, visible, valid, pageNumber, x, y, width, height])

  if (!valid) return null
  return (
    <button
      ref={button}
      type="button"
      aria-label={`Open figure on page ${pageNumber} in Original`}
      className="relative block w-full cursor-pointer overflow-hidden rounded-md bg-muted focus-visible:outline-2 focus-visible:outline-ring"
      style={{ aspectRatio: `${width} / ${height}` }}
      onClick={() => actions?.onOpenOriginal?.(pageNumber)}
    >
      {url && (
        // The source is a short-lived crop from the locally loaded PDF.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={`Figure from page ${pageNumber}`}
          className="absolute inset-0 size-full object-contain"
        />
      )}
    </button>
  )
}
