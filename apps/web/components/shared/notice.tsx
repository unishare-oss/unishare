'use client'

import type { ReactNode } from 'react'
import { AlertTriangle, Info, Megaphone, Wrench, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/** What a notice is about, which sets its icon and colour. */
export type NoticeTone = 'info' | 'warning' | 'maintenance' | 'announcement'

const TONE: Record<NoticeTone, { icon: typeof Info; className: string; iconClass: string }> = {
  info: { icon: Info, className: 'bg-sky-soft text-ink', iconClass: 'text-sky' },
  warning: {
    icon: AlertTriangle,
    className: 'bg-brand-soft text-ink',
    iconClass: 'text-brand-edge',
  },
  maintenance: { icon: Wrench, className: 'bg-surface-2 text-ink', iconClass: 'text-brand-edge' },
  announcement: { icon: Megaphone, className: 'bg-sky-soft text-ink', iconClass: 'text-sky' },
}

/**
 * One line of news for the student: an outage, maintenance, or an announcement.
 *
 * A polite live region, so a screen reader mentions it without cutting in. `onDismiss` adds a close
 * button; leave it out for notices that must stay, such as maintenance.
 */
export function Notice({
  tone,
  children,
  action,
  onDismiss,
  className,
}: {
  tone: NoticeTone
  children: ReactNode
  /** A link or button after the text, such as "Read more". */
  action?: ReactNode
  onDismiss?: () => void
  className?: string
}) {
  const { icon: Icon, className: toneClass, iconClass } = TONE[tone]

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-start gap-2.5 rounded-(--r-s) px-3 py-2.5 text-[13.5px] leading-relaxed',
        toneClass,
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn('mt-0.5 size-4 shrink-0', iconClass)}
        strokeWidth={2}
      />
      <div className="min-w-0 flex-1">
        {children}
        {action && <span className="ml-1.5 font-semibold">{action}</span>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="-m-1 shrink-0 rounded p-1 text-muted-foreground outline-none hover:text-ink focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  )
}
