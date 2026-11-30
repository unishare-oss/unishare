'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Megaphone, Plus, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import {
  getAdminNoticesControllerFindAllQueryKey,
  useAdminNoticesControllerCreate,
  useAdminNoticesControllerFindAll,
  useAdminNoticesControllerRemove,
  useAdminNoticesControllerUpdate,
} from '@/src/lib/api/generated/admin/admin'
import { getNoticesControllerFindActiveQueryKey } from '@/src/lib/api/generated/notices/notices'
import { useUniversitiesControllerFindAll } from '@/src/lib/api/generated/universities/universities'
import type { SiteNoticeEntity } from '@/src/lib/api/generated/unishareAPI.schemas'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { LoadingSpinner } from '@/components/shared/loading-spinner'
import { Button } from '@/components/ui/button'
import { NoticeFormDialog } from '@/components/admin/notices/notice-form-dialog'
import { noticeStatus, type NoticeStatus } from '@/components/admin/notices/notice-status'
import { cn } from '@/lib/utils'

const STATUS_CLASS: Record<NoticeStatus, string> = {
  live: 'bg-brand/10 text-foreground',
  scheduled: 'bg-sky-soft text-foreground',
  ended: 'bg-muted text-text-muted',
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error && err.message ? err.message : fallback
}

export default function AdminNoticesPage() {
  const queryClient = useQueryClient()
  const [formOpen, setFormOpen] = useState(false)
  const [toDelete, setToDelete] = useState<SiteNoticeEntity | null>(null)

  const {
    data: notices,
    isLoading,
    isError,
    refetch,
  } = useAdminNoticesControllerFindAll({
    query: { select: (r) => r.data },
  })
  const { data: universities } = useUniversitiesControllerFindAll({
    query: { select: (r) => r.data },
  })
  const schoolName = (id: string) =>
    universities?.find((u) => u.id === id)?.shortName ?? 'One university'

  // The admin list and the bar at the top of the admin's own page both change.
  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getAdminNoticesControllerFindAllQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getNoticesControllerFindActiveQueryKey() }),
    ])

  const { mutateAsync: create } = useAdminNoticesControllerCreate({
    mutation: {
      onSuccess: invalidate,
      onError: (err) => toast.error(errorMessage(err, 'Could not publish the notice')),
    },
  })
  const {
    mutate: update,
    isPending: ending,
    variables: endingVars,
  } = useAdminNoticesControllerUpdate({
    mutation: {
      onSuccess: invalidate,
      onError: (err) => toast.error(errorMessage(err, 'Could not end the notice')),
    },
  })
  const { mutate: remove, isPending: removing } = useAdminNoticesControllerRemove({
    mutation: {
      onSuccess: () => {
        setToDelete(null)
        return invalidate()
      },
      onError: (err) => toast.error(errorMessage(err, 'Could not delete the notice')),
    },
  })

  const list = notices ?? []

  return (
    <div className="flex flex-col min-h-screen">
      <PageHeader
        title="Site Notices"
        large
        subtitle="Maintenance stays up until it ends. Students can dismiss announcements."
        action={
          <Button variant="brand" size="sm" onClick={() => setFormOpen(true)}>
            <Plus className="size-4" strokeWidth={1.5} aria-hidden="true" />
            New notice
          </Button>
        }
      />

      {isLoading ? (
        <div className="flex justify-center py-16" role="status" aria-label="Loading notices">
          <LoadingSpinner />
        </div>
      ) : isError ? (
        // Not the empty state: an admin who reads "no notices" might publish a duplicate.
        <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
          <TriangleAlert aria-hidden="true" className="size-6 text-brand-edge" />
          <p className="text-sm text-foreground">Could not load the notices.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          message="No notices yet"
          description="Publish one to show a bar at the top of every page."
        />
      ) : (
        <ul className="divide-y divide-border bg-card">
          {list.map((notice) => {
            const status = noticeStatus(notice)
            return (
              <li
                key={notice.id}
                className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-start"
              >
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-text-muted">
                    <span
                      className={cn(
                        'rounded-[6px] px-1.5 py-0.5 font-semibold',
                        STATUS_CLASS[status],
                      )}
                    >
                      {status}
                    </span>
                    <span>{notice.kind === 'MAINTENANCE' ? 'Maintenance' : 'Announcement'}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {notice.universityId ? schoolName(notice.universityId) : 'Everyone'}
                    </span>
                  </div>
                  <p className="text-sm text-foreground">{notice.message}</p>
                  {notice.linkUrl && (
                    <a
                      href={notice.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 block truncate text-xs text-sky hover:underline"
                    >
                      {notice.linkLabel || 'Read more'} · {notice.linkUrl}
                    </a>
                  )}
                  <p className="mt-1 font-mono text-xs text-text-muted">
                    {when(notice.startsAt)} → {notice.endsAt ? when(notice.endsAt) : 'until ended'}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {/* A scheduled notice can't end before it starts; delete it instead. */}
                  {status === 'live' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={ending && endingVars?.id === notice.id}
                      onClick={() =>
                        update({ id: notice.id, data: { endsAt: new Date().toISOString() } })
                      }
                    >
                      End now
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => setToDelete(notice)}>
                    Delete
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <NoticeFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={(data) => create({ data })}
      />

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete notice?"
        description="It disappears for everyone straight away. To keep a record, end it instead."
        confirmLabel="Delete"
        isPending={removing}
        onConfirm={() => toDelete && remove({ id: toDelete.id })}
      />
    </div>
  )
}
