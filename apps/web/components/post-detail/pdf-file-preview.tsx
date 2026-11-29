import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import { PdfViewer } from '@/components/shared/pdf-viewer/pdf-viewer'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useUIStore } from '@/lib/store'
import { ReadingStatus } from '@/src/lib/api/generated/unishareAPI.schemas'
import { ReadingView } from './reading-view'

interface PdfFilePreviewProps {
  postId: string
  fileId: string
  readingStatus: ReadingStatus
  loadOriginal: (fileId: string, signal: AbortSignal) => Promise<string>
}

function subscribeToHydration(onChange: () => void) {
  const unsubscribeStart = useUIStore.persist.onHydrate(onChange)
  const unsubscribeFinish = useUIStore.persist.onFinishHydration(onChange)
  return () => {
    unsubscribeStart()
    unsubscribeFinish()
  }
}

function OriginalPdf({
  fileId,
  loadOriginal,
}: Pick<PdfFilePreviewProps, 'fileId' | 'loadOriginal'>) {
  const [url, setUrl] = useState<string>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void loadOriginal(fileId, signal).then(
      (objectUrl) => {
        if (!signal.aborted) setUrl(objectUrl)
      },
      () => {
        if (!signal.aborted) setFailed(true)
      },
    )
    return () => controller.abort()
  }, [fileId, loadOriginal])

  return (
    <div className="bg-card-dark rounded-lg overflow-hidden border border-border">
      {url ? (
        <PdfViewer key={url} url={url} storageKey={fileId} />
      ) : failed ? (
        <p role="alert" className="p-4 text-sm text-text-muted">
          Couldn’t load the original PDF.
        </p>
      ) : (
        <p role="status" className="p-4 text-sm text-text-muted">
          Loading original PDF…
        </p>
      )}
    </div>
  )
}

export function PdfFilePreview({
  postId,
  fileId,
  readingStatus,
  loadOriginal,
}: PdfFilePreviewProps) {
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    useUIStore.persist.hasHydrated,
    () => false,
  )
  const preference = useUIStore((state) => state.documentView)
  const setDocumentView = useUIStore((state) => state.setDocumentView)
  const messageId = useId()

  const ready = readingStatus === ReadingStatus.READY
  const unavailableMessage =
    readingStatus === ReadingStatus.SCANNED
      ? 'No text to show in Reading view'
      : readingStatus === ReadingStatus.TOO_LONG
        ? 'Too long for Reading view'
        : undefined
  const original = <OriginalPdf fileId={fileId} loadOriginal={loadOriginal} />
  if (!ready && !unavailableMessage) return original

  const view = ready && hydrated && preference === 'reading' ? 'reading' : 'original'

  return (
    <Tabs
      value={view}
      activationMode="manual"
      onValueChange={(value) => {
        if (ready && hydrated && (value === 'reading' || value === 'original')) {
          setDocumentView(value)
        }
      }}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <TabsList
          aria-label="PDF view"
          aria-describedby={unavailableMessage ? messageId : undefined}
        >
          <TabsTrigger value="reading" disabled={!ready || !hydrated}>
            Reading view
          </TabsTrigger>
          <TabsTrigger value="original">Original</TabsTrigger>
        </TabsList>
        {unavailableMessage && (
          <p id={messageId} className="text-xs text-text-muted">
            {unavailableMessage}
          </p>
        )}
      </div>
      <TabsContent value="reading" className="min-w-0">
        {view === 'reading' && <ReadingView postId={postId} fileId={fileId} />}
      </TabsContent>
      <TabsContent value="original" className="min-w-0">
        {view === 'original' && original}
      </TabsContent>
    </Tabs>
  )
}
