'use client'

import { REPORT_LIMITS } from '@unishare/config'

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Flag } from 'lucide-react'
import { useState } from 'react'
import { useReportPost } from '@/hooks/useReportPost'
import { cn } from '@/lib/utils'
import { ACTION_PILL } from '@/lib/constants'

interface ReportDialogProps {
  postId: string
  onSuccess?: () => void
  /** Render the trigger as a labelled action pill (post detail) instead of an icon button. */
  pill?: boolean
  /**
   * Pass both to open the dialog from elsewhere too, such as a right-click menu. The trigger
   * button still opens it.
   */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

type ReportReason = 'SPAM' | 'OFFENSIVE' | 'COPYRIGHT' | 'OTHER'

const REPORT_REASONS: { value: ReportReason; label: string; description: string }[] = [
  { value: 'SPAM', label: 'Spam', description: 'Duplicate, off-topic, or self-promotion' },
  { value: 'OFFENSIVE', label: 'Offensive', description: 'Inappropriate language or content' },
  { value: 'COPYRIGHT', label: 'Copyright', description: 'Violates intellectual property rights' },
  { value: 'OTHER', label: 'Other', description: 'Other policy violation' },
]

export function ReportDialog({
  postId,
  onSuccess,
  pill = false,
  open: controlledOpen,
  onOpenChange,
}: ReportDialogProps) {
  const [ownOpen, setOwnOpen] = useState(false)
  const open = controlledOpen ?? ownOpen
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setOwnOpen(next)
    onOpenChange?.(next)
  }
  const [selectedReason, setSelectedReason] = useState<ReportReason | null>(null)
  const [comment, setComment] = useState('')
  const { mutate: reportPost, isPending } = useReportPost()

  function handleSubmit() {
    if (!selectedReason) return
    reportPost(
      { postId, reason: selectedReason, comment: comment.trim() || undefined },
      {
        onSuccess: () => {
          setOpen(false)
          setSelectedReason(null)
          setComment('')
          onSuccess?.()
        },
      },
    )
  }

  function handleOpenChange(next: boolean) {
    if (!next) {
      setSelectedReason(null)
      setComment('')
    }
    setOpen(next)
  }

  return (
    <>
      {pill ? (
        <button type="button" className={ACTION_PILL} onClick={() => setOpen(true)}>
          <Flag className="size-5" strokeWidth={2} />
          <span className="max-sm:sr-only">Report</span>
        </button>
      ) : (
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0 mt-1 hover:bg-background text-text-muted hover:text-destructive"
          onClick={() => setOpen(true)}
          aria-label="Report post"
        >
          <Flag className="size-4" strokeWidth={1.5} />
        </Button>
      )}

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Report post</DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            {REPORT_REASONS.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setSelectedReason(r.value)}
                className={cn(
                  'w-full text-left px-4 py-3 rounded-lg border transition-colors',
                  selectedReason === r.value
                    ? 'border-brand-edge bg-brand-soft text-foreground'
                    : 'border-border hover:border-border/80 hover:bg-muted text-foreground',
                )}
              >
                <p className="text-sm font-medium">{r.label}</p>
                <p className="text-xs text-text-muted mt-0.5">{r.description}</p>
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm text-text-muted">
              Additional context{' '}
              <span className="text-xs">(optional, max {REPORT_LIMITS.commentMax} chars)</span>
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, REPORT_LIMITS.commentMax))}
              rows={3}
              placeholder="Add any details that would help our moderators..."
              className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand"
            />
            <p className="text-right text-xs text-text-muted">
              {comment.length}/{REPORT_LIMITS.commentMax}
            </p>
          </div>

          <Button onClick={handleSubmit} disabled={!selectedReason || isPending} className="w-full">
            {isPending ? 'Submitting…' : 'Submit report'}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  )
}
