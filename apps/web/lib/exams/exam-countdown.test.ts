import { describe, expect, it } from 'vitest'
import { getExamCountdown } from './exam-countdown'
import type { ExamEntity } from '@/src/lib/api/generated/unishareAPI.schemas'

const exam = (id: string, startsAt: string, title = 'Final') =>
  ({ id, title, startsAt, course: { code: 'CSC213' } }) as unknown as ExamEntity

// A Monday evening, local time.
const now = new Date(2026, 11, 7, 20, 0)

describe('getExamCountdown', () => {
  it('is quiet when the next exam is more than three days away', () => {
    expect(getExamCountdown([exam('e1', new Date(2026, 11, 11, 9).toISOString())], now)).toBeNull()
  })

  it('flags an exam three days away as soon', () => {
    const countdown = getExamCountdown([exam('e1', new Date(2026, 11, 10, 9).toISOString())], now)

    expect(countdown).toMatchObject({
      stage: 'soon',
      daysLeft: 3,
      short: '3d',
      when: 'in 3 days',
      label: 'CSC213 Final',
    })
    expect(countdown?.description).toBe(
      'Exam coming up: CSC213 Final, in 3 days, on Thursday 10 December at 09:00.',
    )
  })

  it('counts calendar days, so an exam at 09:00 tomorrow is tomorrow tonight', () => {
    const countdown = getExamCountdown([exam('e1', new Date(2026, 11, 8, 9).toISOString())], now)

    expect(countdown).toMatchObject({ stage: 'tomorrow', short: '1d', when: 'tomorrow 09:00' })
  })

  it('says today for an exam later today', () => {
    const countdown = getExamCountdown(
      [exam('e1', new Date(2026, 11, 7, 21, 30).toISOString())],
      now,
    )

    expect(countdown).toMatchObject({ stage: 'today', short: 'Today', when: 'today 21:30' })
  })

  it('goes away once the exam has started', () => {
    expect(getExamCountdown([exam('e1', new Date(2026, 11, 7, 19).toISOString())], now)).toBeNull()
  })

  it('picks the soonest exam whatever the order', () => {
    const countdown = getExamCountdown(
      [
        exam('later', new Date(2026, 11, 9, 9).toISOString(), 'Quiz'),
        exam('sooner', new Date(2026, 11, 8, 9).toISOString(), 'Midterm'),
      ],
      now,
    )

    expect(countdown?.exam.id).toBe('sooner')
  })

  it('is quiet with no exams', () => {
    expect(getExamCountdown([], now)).toBeNull()
  })
})
