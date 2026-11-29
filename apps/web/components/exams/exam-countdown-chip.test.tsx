import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { ExamCountdownChip } from '@/components/exams/exam-countdown-chip'

const mocks = vi.hoisted(() => ({
  auth: { user: { department: { id: 'd1' } }, isAuthenticated: true, isGuest: false } as {
    user: { department: { id: string } | null } | null
    isAuthenticated: boolean
    isGuest: boolean
  },
  exams: [] as unknown[],
  params: undefined as unknown,
  enabled: undefined as boolean | undefined,
}))

vi.mock('@/contexts/auth-context', () => ({ useAuth: () => mocks.auth }))
vi.mock('@/src/lib/api/generated/exams/exams', () => ({
  useExamsControllerFindAll: (params: unknown, options: { query: { enabled: boolean } }) => {
    mocks.params = params
    mocks.enabled = options.query.enabled
    return { data: options.query.enabled ? mocks.exams : undefined }
  },
}))

const tomorrowAtNine = () => {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(9, 0, 0, 0)
  return d.toISOString()
}

describe('ExamCountdownChip', () => {
  beforeEach(() => {
    mocks.auth = { user: { department: { id: 'd1' } }, isAuthenticated: true, isGuest: false }
    mocks.exams = [
      { id: 'e1', title: 'Final', startsAt: tomorrowAtNine(), course: { code: 'CSC213' } },
    ]
  })

  afterEach(() => vi.useRealTimers())

  it('links to the calendar with the exam and when it is', () => {
    render(<ExamCountdownChip />)

    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', '/calendar')
    expect(link).toHaveTextContent('CSC213 Final · tomorrow 09:00')
    expect(link).toHaveAccessibleName(
      'Exam coming up: CSC213 Final, tomorrow 09:00. Open the calendar.',
    )
  })

  it('asks for the student’s own exams, as the Today card does', () => {
    render(<ExamCountdownChip />)

    expect(mocks.params).toMatchObject({ mine: true })
  })

  it('shows only the short form when compact', () => {
    render(<ExamCountdownChip compact />)

    expect(screen.getByRole('link')).toHaveTextContent(/^1d$/)
  })

  it.each([
    ['a guest', { user: { department: null }, isAuthenticated: true, isGuest: true }],
    ['someone signed out', { user: null, isAuthenticated: false, isGuest: false }],
    [
      'a student without a department',
      { user: { department: null }, isAuthenticated: true, isGuest: false },
    ],
  ])('shows nothing to %s and fetches nothing', (_who, auth) => {
    mocks.auth = auth
    const { container } = render(<ExamCountdownChip />)

    expect(container).toBeEmptyDOMElement()
    expect(mocks.enabled).toBe(false)
  })

  it('goes away once the exam starts, without a reload', () => {
    vi.useFakeTimers()
    const startsAt = new Date(Date.now() + 2 * 60_000)
    mocks.exams = [
      { id: 'e1', title: 'Final', startsAt: startsAt.toISOString(), course: { code: 'CSC213' } },
    ]
    render(<ExamCountdownChip />)
    expect(screen.getByRole('link')).toBeInTheDocument()

    act(() => vi.advanceTimersByTime(3 * 60_000))

    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('shows nothing when no exam is close', () => {
    mocks.exams = []
    const { container } = render(<ExamCountdownChip />)

    expect(container).toBeEmptyDOMElement()
  })
})
