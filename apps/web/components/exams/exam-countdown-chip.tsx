'use client'

import Link from 'next/link'
import { addDays, startOfDay } from 'date-fns'
import { useAuth } from '@/contexts/auth-context'
import { useNowTick } from '@/hooks/use-now-tick'
import { getExamCountdown, type CountdownStage } from '@/lib/exams/exam-countdown'
import { cn } from '@/lib/utils'
import { useExamsControllerFindAll } from '@/src/lib/api/generated/exams/exams'

// The same window and filter as the Today page's exam card, so both read one cached request.
const WINDOW_DAYS = 60
// The chip stays mounted for the whole visit, so it re-reads the clock: "Today" turns into nothing
// once the exam starts, and the stage moves on at midnight.
const CLOCK_TICK_MS = 60_000

const STAGE_CLASS: Record<CountdownStage, string> = {
  soon: 'bg-surface-2 text-ink shadow-[inset_0_0_0_1.5px_var(--line)]',
  tomorrow: 'bg-brand-soft text-brand-edge shadow-[inset_0_0_0_1.5px_var(--brand)]',
  today: 'bg-brand text-on-brand shadow-press-brand',
}

const DOT_CLASS: Record<CountdownStage, string> = {
  soon: 'bg-sky',
  tomorrow: 'bg-brand-edge',
  // Pulses on the day itself only, and holds still for anyone who asked for less motion.
  today: 'bg-on-brand animate-pulse motion-reduce:animate-none',
}

/**
 * A small pill that follows the student around the site when their next exam is three days away
 * or less. It links to the calendar, gets louder as the day nears, and is gone once the exam starts.
 *
 * Uses the student's own exams ("My exams"), the same ones the Today card counts down. Renders
 * nothing for guests, students without a department, and anyone with no exam that close.
 *
 * `compact` shows only the dot and "2d" or "Today", for the narrow rail and the phone top bar.
 */
export function ExamCountdownChip({
  compact = false,
  className,
}: {
  compact?: boolean
  className?: string
}) {
  const { user, isAuthenticated, isGuest } = useAuth()
  const enabled = isAuthenticated && !isGuest && !!user?.department

  const now = new Date(useNowTick(CLOCK_TICK_MS))
  const dayStart = startOfDay(now)
  const { data: exams } = useExamsControllerFindAll(
    { from: dayStart.toISOString(), to: addDays(dayStart, WINDOW_DAYS).toISOString(), mine: true },
    { query: { enabled, select: (response) => response.data } },
  )

  const countdown = enabled ? getExamCountdown(exams ?? [], now) : null
  if (!countdown) return null

  return (
    <Link
      href="/calendar"
      aria-label={`${countdown.description} Open the calendar.`}
      title={countdown.description}
      className={cn(
        'inline-flex min-w-0 items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-semibold outline-none transition-[translate] duration-150 ease-out hover:-translate-y-px focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:hover:translate-y-0',
        STAGE_CLASS[countdown.stage],
        compact && 'justify-center px-2.5',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn('size-2 shrink-0 rounded-full', DOT_CLASS[countdown.stage])}
      />
      {compact ? (
        <span className="tabular-nums">{countdown.short}</span>
      ) : (
        <span className="min-w-0 truncate">
          {countdown.label} · {countdown.when}
        </span>
      )}
    </Link>
  )
}
