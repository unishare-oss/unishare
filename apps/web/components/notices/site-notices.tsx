'use client'

import { useState } from 'react'
import { Notice } from '@/components/shared/notice'
import { useNoticesControllerFindActive } from '@/src/lib/api/generated/notices/notices'
import type { SiteNoticeEntity } from '@/src/lib/api/generated/unishareAPI.schemas'

const DISMISSED_KEY = 'unishare-dismissed-notices'
// New and ended notices show up within this long without a reload.
const REFRESH_MS = 5 * 60 * 1000
// Only the newest dismissals are kept, so the list stays small. Ids are not dropped for being
// missing from the current list: another reader of this browser may see other notices.
const DISMISSED_MAX = 50

function readDismissed(): string[] {
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY)
    const ids: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

function writeDismissed(ids: string[]) {
  try {
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(ids))
  } catch {
    // Private browsing or a full store: the notice is still dismissed for this visit.
  }
}

/**
 * The site's notices, at the top of every page: maintenance and outages, which stay until they end,
 * and announcements, which a student can dismiss. The server already narrows them to the reader's
 * university, so a per-university notice only reaches that school.
 *
 * A dismissal is kept per notice id in this browser, so a new announcement still shows.
 */
export function SiteNotices() {
  const { data: notices } = useNoticesControllerFindActive({
    query: { select: (response) => response.data, refetchInterval: REFRESH_MS, retry: false },
  })
  const [dismissed, setDismissed] = useState<string[]>(() =>
    typeof window === 'undefined' ? [] : readDismissed(),
  )

  const visible = (notices ?? []).filter(
    (notice) => notice.kind === 'MAINTENANCE' || !dismissed.includes(notice.id),
  )
  if (visible.length === 0) return null

  function dismiss(notice: SiteNoticeEntity) {
    const next = [...dismissed.filter((id) => id !== notice.id), notice.id].slice(-DISMISSED_MAX)
    setDismissed(next)
    writeDismissed(next)
  }

  return (
    <div className="grid gap-2 px-4 pt-3 md:px-6 md:pt-[22px]">
      {visible.map((notice) => (
        <Notice
          key={notice.id}
          tone={notice.kind === 'MAINTENANCE' ? 'maintenance' : 'announcement'}
          onDismiss={notice.kind === 'ANNOUNCEMENT' ? () => dismiss(notice) : undefined}
          action={
            notice.linkUrl ? (
              <a
                href={notice.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky underline-offset-2 hover:underline"
              >
                {notice.linkLabel || 'Read more'}
              </a>
            ) : undefined
          }
        >
          {notice.message}
        </Notice>
      ))}
    </div>
  )
}
