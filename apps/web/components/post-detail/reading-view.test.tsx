import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useFilesControllerGetReadingDoc } from '@/src/lib/api/generated/files/files'
import type { ReadingDocEntity } from '@/src/lib/api/generated/unishareAPI.schemas'
import { usePdfiumEngine } from '@embedpdf/engines/react'
import { useSharedPdfEngine } from '@/components/shared/pdf-viewer/pdf-engine-provider'
import { useEffect } from 'react'
import { useUIStore } from '@/lib/store'
import { PdfFilePreview } from './pdf-file-preview'
import { ReadingView } from './reading-view'

vi.mock('@/src/lib/api/generated/files/files', () => ({
  useFilesControllerGetReadingDoc: vi.fn(),
}))

vi.mock('@embedpdf/engines/react', () => ({ usePdfiumEngine: vi.fn() }))

vi.mock('@/components/shared/pdf-viewer/pdf-viewer', () => ({
  PdfViewer: function MockOriginalPdf({ initialPage }: { initialPage?: number }) {
    const engine = useSharedPdfEngine()
    return engine ? <div>Original PDF page {initialPage}</div> : null
  },
}))

const useReadingDoc = vi.mocked(useFilesControllerGetReadingDoc)
const readingProps = {
  postId: 'p1',
  fileId: 'f1',
  loadOriginal: vi.fn(async () => 'blob:original'),
  onOpenOriginal: vi.fn(),
}

describe('ReadingView', () => {
  beforeEach(() => useReadingDoc.mockReset())
  afterEach(() => {
    vi.unstubAllGlobals()
    useUIStore.getState().setDocumentView('original')
  })

  it('renders reading blocks and marks each original page when its text starts', () => {
    const doc: ReadingDocEntity = {
      version: 1,
      source: 'pdf',
      blocks: [
        { type: 'heading', level: 1, page: 1, text: 'Vectors' },
        { type: 'paragraph', page: 1, runs: [{ text: 'A vector' }, { text: ' has components.' }] },
        { type: 'list', ordered: false, page: 1, items: [[{ text: 'Choose a basis' }]] },
        { type: 'figure', page: 2, box: [0, 0, 1, 1] },
        { type: 'image', fileKey: 'reading/1/chart.png', alt: 'A chart' },
        { type: 'heading', level: 2, page: 3, text: 'Projection' },
        { type: 'list', ordered: true, page: 3, items: [[{ text: 'Find the dot product' }]] },
      ],
    }
    useReadingDoc.mockReturnValue({ data: doc } as never)

    render(<ReadingView {...readingProps} />)

    expect(screen.getByRole('heading', { level: 2, name: 'Vectors' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 3, name: 'Projection' })).toBeVisible()
    expect(screen.getByText('A vector has components.').tagName).toBe('P')
    const [bullets, steps] = screen.getAllByRole('list')
    expect(bullets.tagName).toBe('UL')
    expect(bullets).toHaveTextContent('Choose a basis')
    expect(steps.tagName).toBe('OL')
    expect(steps).toHaveTextContent('Find the dot product')
    expect(screen.getAllByText(/^p\. /).map((marker) => marker.textContent)).toEqual([
      'p. 1',
      'p. 2',
      'p. 3',
    ])
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('renders Word documents without page markers, with lazy images and script-like text as text', () => {
    const doc = {
      version: 6,
      source: 'docx',
      blocks: [
        { type: 'heading', level: 1, text: 'Vectors' },
        { type: 'paragraph', runs: [{ text: '<script>alert(1)</script>' }] },
        { type: 'image', fileKey: 'reading/f1/1.png', alt: 'A chart', url: 'https://cdn/1.png' },
        { type: 'image', fileKey: 'reading/f1/2.png', url: undefined },
      ],
    } as ReadingDocEntity
    useReadingDoc.mockReturnValue({ data: doc } as never)

    const { container } = render(<ReadingView {...readingProps} />)

    expect(screen.queryByText(/^p\. /)).not.toBeInTheDocument()
    expect(screen.getByText('<script>alert(1)</script>')).toBeVisible()
    expect(container.querySelector('script')).toBeNull()
    const image = screen.getByRole('img', { name: 'A chart' })
    expect(image).toHaveAttribute('src', 'https://cdn/1.png')
    expect(image).toHaveAttribute('loading', 'lazy')
    expect(screen.getAllByRole('img')).toHaveLength(1)
  })

  it('keeps text readable while figures load on scroll and opens the tapped figure’s original page', async () => {
    await act(async () => {
      await useUIStore.persist.rehydrate()
      useUIStore.getState().setDocumentView('reading')
    })
    const callbacks = new Map<Element, IntersectionObserverCallback>()
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private readonly callback: IntersectionObserverCallback) {}
        observe(element: Element) {
          callbacks.set(element, this.callback)
        }
        disconnect() {}
      },
    )
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = () => 'blob:figure'
        static revokeObjectURL = vi.fn()
      },
    )
    const page = { index: 2, size: { width: 600, height: 800 } }
    const original = { pages: [null, null, page] }
    const openDocumentUrl = vi.fn(() => ({ toPromise: async () => original }))
    let finishCrop: (blob: Blob) => void = () => {}
    const renderPageRect = vi.fn(() => ({
      toPromise: () =>
        new Promise<Blob>((resolve) => {
          finishCrop = resolve
        }),
    }))
    const closeDocument = vi.fn(() => ({ toPromise: async () => true }))
    const engineMounted = vi.fn()
    const engine = { openDocumentUrl, renderPageRect, closeDocument }
    vi.mocked(usePdfiumEngine).mockImplementation(function useMockPdfiumEngine() {
      useEffect(engineMounted, [])
      return { engine } as never
    })
    useReadingDoc.mockReturnValue({
      data: {
        version: 5,
        source: 'pdf',
        blocks: [
          { type: 'figure', page: 3, box: [30, 200, 120, 60] },
          { type: 'paragraph', page: 3, runs: [{ text: 'Text while figures load.' }] },
          { type: 'figure', page: 3, box: [20, 80, 90, 90] },
        ],
      },
    } as never)
    const loadOriginal = vi.fn(async () => 'blob:original')
    render(
      <PdfFilePreview postId="p1" fileId="f1" readingStatus="READY" loadOriginal={loadOriginal} />,
    )

    const [first, second] = screen.getAllByRole('button', {
      name: 'Open figure on page 3 in Original',
    })
    expect(first).toHaveStyle({ aspectRatio: '120 / 60' })
    expect(screen.getByText('Text while figures load.')).toBeVisible()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(loadOriginal).not.toHaveBeenCalled()

    function show(element: Element) {
      act(() =>
        callbacks.get(element)?.(
          [{ isIntersecting: true }] as IntersectionObserverEntry[],
          {} as IntersectionObserver,
        ),
      )
    }
    show(first)
    await waitFor(() =>
      expect(renderPageRect).toHaveBeenCalledWith(
        original,
        page,
        {
          origin: { x: 30, y: 540 },
          size: { width: 120, height: 60 },
        },
        expect.anything(),
      ),
    )
    expect(renderPageRect).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Text while figures load.')).toBeVisible()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()

    await act(async () => finishCrop(new Blob()))
    expect(screen.getByRole('img')).toHaveAttribute('src', 'blob:figure')
    show(second)
    await waitFor(() => expect(renderPageRect).toHaveBeenCalledTimes(2))
    expect(openDocumentUrl).toHaveBeenCalledTimes(1)

    expect(closeDocument).not.toHaveBeenCalled()
    fireEvent.click(first)
    expect(screen.getByRole('tab', { name: 'Original' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('Original PDF page 3')).toBeVisible()
    expect(closeDocument).toHaveBeenCalledExactlyOnceWith(original)
    expect(engineMounted).toHaveBeenCalledTimes(1)
  })

  it('renders script-like text literally', () => {
    const text = '<script>alert("test")</script>'
    const doc: ReadingDocEntity = {
      version: 1,
      source: 'pdf',
      blocks: [{ type: 'paragraph', page: 1, runs: [{ text }] }],
    }
    useReadingDoc.mockReturnValue({ data: doc } as never)

    const { container } = render(<ReadingView {...readingProps} />)

    expect(screen.getByText(text)).toBeVisible()
    expect(container.querySelector('script')).toBeNull()
  })

  it('shows progress, then offers a retry after an error', () => {
    const refetch = vi.fn()
    useReadingDoc.mockReturnValue({ isPending: true } as never)
    const { rerender } = render(<ReadingView {...readingProps} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading Reading view')

    useReadingDoc.mockReturnValue({ isError: true, refetch } as never)
    rerender(<ReadingView {...readingProps} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load Reading view')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })
})
