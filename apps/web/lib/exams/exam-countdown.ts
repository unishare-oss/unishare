import { differenceInCalendarDays, format } from 'date-fns'
import { examLabel, upcomingExams } from '@/components/today/exam-hero-data'
import type { ExamEntity } from '@/src/lib/api/generated/unishareAPI.schemas'

/** How many calendar days ahead an exam starts showing in the countdown chip. */
export const COUNTDOWN_LEAD_DAYS = 3

/** How close the exam is, which sets how loudly the chip asks for attention. */
export type CountdownStage = 'soon' | 'tomorrow' | 'today'

export interface ExamCountdown {
  exam: ExamEntity
  label: string
  stage: CountdownStage
  /** Calendar days to go: 0 on the day. */
  daysLeft: number
  /** "3d", "1d" or "Today", for a pill too narrow for the label. */
  short: string
  /** "in 3 days", "tomorrow 09:00" or "today 14:30". */
  when: string
  /** The whole thing in a sentence, for screen readers and the tooltip. */
  description: string
}

/**
 * The next exam if it is close enough to flag on every page, or null.
 *
 * Calendar days, not hours: an exam at 09:00 tomorrow is "tomorrow" at 23:00 tonight. An exam that
 * has started is no longer upcoming, so the chip goes away once it begins.
 */
export function getExamCountdown(exams: ExamEntity[], now: Date): ExamCountdown | null {
  const [exam] = upcomingExams(exams, now)
  if (!exam) return null

  const starts = new Date(exam.startsAt)
  const daysLeft = Math.max(0, differenceInCalendarDays(starts, now))
  if (daysLeft > COUNTDOWN_LEAD_DAYS) return null

  const time = format(starts, 'HH:mm')
  const stage: CountdownStage = daysLeft === 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : 'soon'
  const when =
    stage === 'today'
      ? `today ${time}`
      : stage === 'tomorrow'
        ? `tomorrow ${time}`
        : `in ${daysLeft} days`
  const label = examLabel(exam)
  const fullWhen =
    stage === 'soon' ? `${when}, on ${format(starts, 'EEEE d MMMM')} at ${time}` : when

  return {
    exam,
    label,
    stage,
    daysLeft,
    short: stage === 'today' ? 'Today' : `${daysLeft}d`,
    when,
    description: `Exam coming up: ${label}, ${fullWhen}.`,
  }
}
