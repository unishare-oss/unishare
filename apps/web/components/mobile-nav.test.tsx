import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { MobileNav } from '@/components/mobile-nav'

vi.mock('next/navigation', () => ({ usePathname: () => '/feed' }))
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({
    user: { department: { id: 'd1' } },
    isAuthenticated: true,
    isGuest: false,
  }),
}))
vi.mock('@/hooks/use-unread-chat-count', () => ({ useUnreadChatCount: () => 0 }))
vi.mock('@/hooks/use-unread-notification-count', () => ({ useUnreadNotificationCount: () => 0 }))
vi.mock('@/components/exams/exam-countdown-chip', () => ({ ExamCountdownChip: () => null }))
vi.mock('@/src/lib/auth/sign-out', () => ({ signOut: vi.fn() }))

describe('MobileNav', () => {
  // Noto points at nav items by this mark, so another link to the same page (the logo, an exam
  // chip) is never mistaken for the control.
  it('marks each nav link on a phone, the top bar included, and not the logo', () => {
    const { container } = render(<MobileNav />)

    const marked = [...container.querySelectorAll('a[data-nav-item]')].map((a) =>
      a.getAttribute('data-nav-item'),
    )
    expect(marked).toEqual(
      expect.arrayContaining(['today', 'courses', 'profile', 'chat', 'notifications']),
    )
    expect(
      container.querySelector('a[aria-label="Unishare, Today"]')?.hasAttribute('data-nav-item'),
    ).toBe(false)
  })
})
