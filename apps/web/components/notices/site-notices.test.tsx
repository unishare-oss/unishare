import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SiteNoticeEntity } from '@/src/lib/api/generated/unishareAPI.schemas'

const mocks = vi.hoisted(() => ({ notices: [] as SiteNoticeEntity[] }))

vi.mock('@/src/lib/api/generated/notices/notices', () => ({
  useNoticesControllerFindActive: () => ({ data: mocks.notices }),
}))

const { SiteNotices } = await import('./site-notices')

const maintenance: SiteNoticeEntity = {
  id: 'n-maint',
  kind: 'MAINTENANCE',
  message: 'Down for maintenance at 22:00',
  startsAt: '2026-11-29T00:00:00.000Z',
}
const announcement: SiteNoticeEntity = {
  id: 'n-news',
  kind: 'ANNOUNCEMENT',
  message: 'Exam timetables are out',
  linkUrl: 'https://example.com/timetable',
  linkLabel: 'See timetable',
  startsAt: '2026-11-29T00:00:00.000Z',
}

beforeEach(() => {
  window.localStorage.clear()
  mocks.notices = []
})
afterEach(cleanup)

describe('SiteNotices', () => {
  it('renders nothing when there are no notices', () => {
    const { container } = render(<SiteNotices />)
    expect(container).toBeEmptyDOMElement()
  })

  it('keeps maintenance up with no way to dismiss it', () => {
    mocks.notices = [maintenance]
    render(<SiteNotices />)
    expect(screen.getByText('Down for maintenance at 22:00')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument()
  })

  it('shows the announcement link in a new tab', () => {
    mocks.notices = [announcement]
    render(<SiteNotices />)
    const link = screen.getByRole('link', { name: 'See timetable' })
    expect(link).toHaveAttribute('href', 'https://example.com/timetable')
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('remembers a dismissed announcement across visits', async () => {
    mocks.notices = [maintenance, announcement]
    render(<SiteNotices />)
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('Exam timetables are out')).not.toBeInTheDocument()
    expect(screen.getByText('Down for maintenance at 22:00')).toBeInTheDocument()

    cleanup()
    render(<SiteNotices />)
    expect(screen.queryByText('Exam timetables are out')).not.toBeInTheDocument()
  })

  it('still shows a new announcement after an older one was dismissed', () => {
    window.localStorage.setItem('unishare-dismissed-notices', JSON.stringify(['n-old']))
    mocks.notices = [announcement]
    render(<SiteNotices />)
    expect(screen.getByText('Exam timetables are out')).toBeInTheDocument()
  })

  it('keeps dismissals of notices this reader does not see', async () => {
    window.localStorage.setItem('unishare-dismissed-notices', JSON.stringify(['n-other-school']))
    mocks.notices = [announcement]
    render(<SiteNotices />)
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))

    expect(JSON.parse(window.localStorage.getItem('unishare-dismissed-notices')!)).toEqual([
      'n-other-school',
      'n-news',
    ])
  })

  it('keeps only the newest 50 dismissals', async () => {
    const old = Array.from({ length: 50 }, (_, i) => 'n-' + i)
    window.localStorage.setItem('unishare-dismissed-notices', JSON.stringify(old))
    mocks.notices = [announcement]
    render(<SiteNotices />)
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))

    const stored = JSON.parse(window.localStorage.getItem('unishare-dismissed-notices')!)
    expect(stored).toHaveLength(50)
    expect(stored[0]).toBe('n-1')
    expect(stored.at(-1)).toBe('n-news')
  })

  it('ignores a corrupt dismissal store', () => {
    window.localStorage.setItem('unishare-dismissed-notices', '{not json')
    mocks.notices = [announcement]
    render(<SiteNotices />)
    expect(screen.getByText('Exam timetables are out')).toBeInTheDocument()
  })
})
