'use client'

import { useMemo, useRef, useEffect, useState, CSSProperties, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { EmbedPDF } from '@embedpdf/core/react'
import { createPluginRegistration } from '@embedpdf/core'
import { useSharedPdfEngine } from './pdf-engine-provider'
import { DocumentManagerPluginPackage } from '@embedpdf/plugin-document-manager'
import { DocumentContent } from '@embedpdf/plugin-document-manager/react'
import { ViewportPluginPackage } from '@embedpdf/plugin-viewport'
import { Viewport, useViewportElement } from '@embedpdf/plugin-viewport/react'
import { ScrollPluginPackage } from '@embedpdf/plugin-scroll'
import { Scroller, useScroll, useScrollCapability } from '@embedpdf/plugin-scroll/react'
import { RenderPluginPackage } from '@embedpdf/plugin-render'
import { RenderLayer } from '@embedpdf/plugin-render/react'
import { TilingPluginPackage } from '@embedpdf/plugin-tiling'
import { ZoomPluginPackage, ZoomMode } from '@embedpdf/plugin-zoom'
import { InteractionManagerPluginPackage } from '@embedpdf/plugin-interaction-manager'
import {
  PagePointerProvider,
  useInteractionManager,
  useInteractionManagerCapability,
} from '@embedpdf/plugin-interaction-manager/react'
import { HistoryPluginPackage } from '@embedpdf/plugin-history'
import { AnnotationPluginPackage } from '@embedpdf/plugin-annotation'
import { AnnotationLayer, createRenderer } from '@embedpdf/plugin-annotation/react'
import { SearchPluginPackage } from '@embedpdf/plugin-search'
import { SearchLayer } from '@embedpdf/plugin-search/react'
import { SelectionPluginPackage } from '@embedpdf/plugin-selection'
import { SelectionLayer } from '@embedpdf/plugin-selection/react'
import { FullscreenPluginPackage } from '@embedpdf/plugin-fullscreen/react'
import { BookmarkPluginPackage } from '@embedpdf/plugin-bookmark'
import { useAnnotation } from '@embedpdf/plugin-annotation/react'
import type { AnnotationDocumentState } from '@embedpdf/plugin-annotation'
import { PdfToolbar } from './pdf-toolbar'
import { PdfSearchPanel } from './pdf-search-panel'
import { PdfBookmarkPanel } from './pdf-bookmark-panel'
import { usePdfAnnotationStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { PageLayout } from '@embedpdf/plugin-scroll'
import type { PdfAnnotationObject } from '@embedpdf/models'

// PdfAnnotationSubtype.LINK = 2
const LINK_SUBTYPE = 2

interface PdfViewerProps {
  url: string
  storageKey?: string
  className?: string
  style?: CSSProperties
  initialPage?: number
}

interface PdfDocumentProps {
  documentId: string
  storageKey: string
  initialPage?: number
}

const PAN_MODE_ID = 'pan'

function PanOverlay({
  active,
  portalTarget,
}: {
  active: boolean
  portalTarget: HTMLElement | null
}) {
  const viewportRef = useViewportElement()
  const scrollElRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    scrollElRef.current = (viewportRef?.current as HTMLElement) ?? null
  })
  const dragOriginRef = useRef<{
    x: number
    y: number
    scrollLeft: number
    scrollTop: number
  } | null>(null)

  if (!active || !portalTarget) return null

  return createPortal(
    <div
      className="absolute inset-0 cursor-grab active:cursor-grabbing"
      style={{ zIndex: 10, touchAction: 'none' }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        const el = scrollElRef.current
        if (!el) return
        dragOriginRef.current = {
          x: e.clientX,
          y: e.clientY,
          scrollLeft: el.scrollLeft,
          scrollTop: el.scrollTop,
        }
      }}
      onPointerMove={(e) => {
        const el = scrollElRef.current
        if (!el || !dragOriginRef.current) return
        el.scrollLeft = dragOriginRef.current.scrollLeft - (e.clientX - dragOriginRef.current.x)
        el.scrollTop = dragOriginRef.current.scrollTop - (e.clientY - dragOriginRef.current.y)
      }}
      onPointerUp={() => {
        dragOriginRef.current = null
      }}
      onPointerCancel={() => {
        dragOriginRef.current = null
      }}
    />,
    portalTarget,
  )
}

function PdfDocument({ documentId, storageKey, initialPage }: PdfDocumentProps) {
  const { provides: scrollCapability } = useScrollCapability()
  useEffect(() => {
    if (!scrollCapability || !initialPage) return
    return scrollCapability.onLayoutReady((event) => {
      if (event.documentId === documentId && event.isInitial && initialPage <= event.totalPages) {
        scrollCapability
          .forDocument(documentId)
          .scrollToPage({ pageNumber: initialPage, behavior: 'instant' })
      }
    })
  }, [scrollCapability, documentId, initialPage])

  const [showSearch, setShowSearch] = useState(false)
  const [showBookmarks, setShowBookmarks] = useState(false)
  const { provides: scrollProvides } = useScroll(documentId)
  const { provides: annotationProvides } = useAnnotation(documentId)
  const { provides: interactionCapability } = useInteractionManagerCapability()
  const { provides: interactionScope, state: interactionState } = useInteractionManager(documentId)
  const [wrapperEl, setWrapperEl] = useState<HTMLElement | null>(null)

  useEffect(() => {
    if (!interactionCapability) return
    interactionCapability.registerMode({
      id: PAN_MODE_ID,
      scope: 'page',
      exclusive: false,
      cursor: 'grab',
      wantsRawTouch: false,
    })
  }, [interactionCapability])

  const isPanMode = interactionState?.activeMode === PAN_MODE_ID

  const togglePanMode = useCallback(() => {
    if (!interactionScope) return
    if (isPanMode) {
      interactionScope.activateDefaultMode()
    } else {
      interactionScope.activate(PAN_MODE_ID)
    }
  }, [interactionScope, isPanMode])
  const saveAnnotations = usePdfAnnotationStore((s) => s.save)
  const getStoredAnnotations = usePdfAnnotationStore((s) => s.get)

  const scrollRef = useRef(scrollProvides)
  useEffect(() => {
    scrollRef.current = scrollProvides
  }, [scrollProvides])

  const hasRestoredRef = useRef(false)
  useEffect(() => {
    if (!annotationProvides || hasRestoredRef.current) return
    hasRestoredRef.current = true
    const stored = getStoredAnnotations(storageKey)
    if (!stored.length) return
    annotationProvides.importAnnotations(
      stored.map((annotation) => ({ annotation: annotation as PdfAnnotationObject })),
    )
  }, [annotationProvides, getStoredAnnotations, storageKey])

  // PdfAnnotationSubtype.LINK = 2 — exclude link annotations from storage
  const handleAnnotationStateChange = useCallback(
    (docState: AnnotationDocumentState) => {
      const annotations = Object.values(docState.byUid)
        .filter((ta) => ta.commitState !== 'deleted' && (ta.object.type as number) !== 2)
        .map((ta) => ta.object)
      saveAnnotations(storageKey, annotations)
    },
    [saveAnnotations, storageKey],
  )
  useEffect(() => {
    if (!annotationProvides) return
    return annotationProvides.onStateChange(handleAnnotationStateChange)
  }, [annotationProvides, handleAnnotationStateChange])

  const [linkRenderer, setLinkRenderer] = useState<ReturnType<typeof createRenderer> | null>(null)
  useEffect(() => {
    setLinkRenderer(
      createRenderer({
        id: 'link',
        matches: (a): a is typeof a => (a as { type: number }).type === LINK_SUBTYPE,
        render: ({ currentObject, scale, onClick }) => {
          const w = (currentObject as { rect: { size: { width: number; height: number } } }).rect
            .size.width
          const h = (currentObject as { rect: { size: { width: number; height: number } } }).rect
            .size.height
          return (
            <svg
              style={{
                position: 'absolute',
                width: w * scale,
                height: h * scale,
                pointerEvents: 'none',
              }}
              width={w * scale}
              height={h * scale}
              viewBox={`0 0 ${w} ${h}`}
            >
              <rect
                x={0}
                y={0}
                width={w}
                height={h}
                fill="transparent"
                onPointerDown={onClick}
                style={{ cursor: 'pointer', pointerEvents: 'visible' }}
              />
            </svg>
          )
        },
        interactionDefaults: { isDraggable: false, isResizable: false, isRotatable: false },
        useAppearanceStream: false,
        selectOverride: (e, annotation) => {
          e.stopPropagation()
          const target = (
            annotation.object as {
              target?: {
                type: string
                destination?: { pageIndex: number }
                action?: { destination?: { pageIndex: number } }
              }
            }
          ).target
          if (!target) return
          let pageIndex: number | undefined
          if (target.type === 'destination' && target.destination) {
            pageIndex = target.destination.pageIndex
          } else if (target.type === 'action' && target.action?.destination) {
            pageIndex = target.action.destination.pageIndex
          }
          if (pageIndex !== undefined) {
            scrollRef.current?.scrollToPage({ pageNumber: pageIndex + 1 })
          }
        },
        hideSelectionMenu: () => true,
      }),
    )
  }, [])

  return (
    <div className="flex flex-col h-full border border-border rounded-md overflow-hidden">
      <PdfToolbar
        documentId={documentId}
        onSearchToggle={() => setShowSearch((v) => !v)}
        onBookmarkToggle={() => setShowBookmarks((v) => !v)}
        showSearch={showSearch}
        showBookmarks={showBookmarks}
        isPanMode={isPanMode}
        onPanModeToggle={togglePanMode}
      />
      <div className="flex flex-1 min-h-0">
        {showBookmarks && (
          <PdfBookmarkPanel documentId={documentId} onClose={() => setShowBookmarks(false)} />
        )}
        <div
          ref={(el) => {
            if (el) setWrapperEl(el)
          }}
          className="relative flex-1 min-w-0 min-h-0"
        >
          <Viewport
            documentId={documentId}
            style={{ width: '100%', height: '100%', backgroundColor: '#e7e3de' }}
          >
            <PanOverlay active={isPanMode} portalTarget={wrapperEl} />
            <Scroller
              documentId={documentId}
              renderPage={({ pageIndex }: PageLayout) => (
                <PagePointerProvider
                  documentId={documentId}
                  pageIndex={pageIndex}
                  style={{
                    background: '#fff',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
                    userSelect: 'none',
                    touchAction: 'pinch-zoom',
                  }}
                >
                  <RenderLayer
                    documentId={documentId}
                    pageIndex={pageIndex}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
                  />
                  <AnnotationLayer
                    documentId={documentId}
                    pageIndex={pageIndex}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
                    annotationRenderers={linkRenderer ? [linkRenderer] : []}
                  />
                  <SelectionLayer documentId={documentId} pageIndex={pageIndex} />
                  <SearchLayer
                    documentId={documentId}
                    pageIndex={pageIndex}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
                  />
                </PagePointerProvider>
              )}
            />
          </Viewport>
          {showSearch && (
            <PdfSearchPanel documentId={documentId} onClose={() => setShowSearch(false)} />
          )}
        </div>
      </div>
    </div>
  )
}

export function PdfViewer({ url, storageKey, className, style, initialPage }: PdfViewerProps) {
  const engine = useSharedPdfEngine()

  const plugins = useMemo(
    () => [
      createPluginRegistration(DocumentManagerPluginPackage, {
        initialDocuments: [{ url }],
      }),
      createPluginRegistration(TilingPluginPackage),
      createPluginRegistration(ViewportPluginPackage),
      createPluginRegistration(ScrollPluginPackage),
      createPluginRegistration(RenderPluginPackage),
      createPluginRegistration(ZoomPluginPackage, {
        defaultZoomLevel: ZoomMode.FitWidth,
      }),
      createPluginRegistration(InteractionManagerPluginPackage),
      createPluginRegistration(HistoryPluginPackage),
      createPluginRegistration(AnnotationPluginPackage),
      createPluginRegistration(SearchPluginPackage),
      createPluginRegistration(SelectionPluginPackage),
      createPluginRegistration(FullscreenPluginPackage),
      createPluginRegistration(BookmarkPluginPackage),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  if (!engine) {
    return (
      <div className={cn('w-full h-[500px] md:h-[600px]', className)} style={style}>
        <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
          Loading PDF engine…
        </div>
      </div>
    )
  }

  return (
    <div className={cn('w-full h-[500px] md:h-[600px]', className)} style={style}>
      <EmbedPDF engine={engine} plugins={plugins}>
        {({ activeDocumentId }) => (
          <DocumentContent documentId={activeDocumentId}>
            {({ isLoaded }) =>
              isLoaded && activeDocumentId ? (
                <PdfDocument
                  documentId={activeDocumentId}
                  storageKey={storageKey ?? url}
                  initialPage={initialPage}
                />
              ) : null
            }
          </DocumentContent>
        )}
      </EmbedPDF>
    </div>
  )
}
