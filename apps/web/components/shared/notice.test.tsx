import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Notice } from '@/components/shared/notice'

describe('Notice', () => {
  it('announces its text politely, with its action', () => {
    render(
      <Notice tone="announcement" action={<a href="/changelog">Read more</a>}>
        Exam timetables are in.
      </Notice>,
    )

    const notice = screen.getByRole('status')
    expect(notice).toHaveAttribute('aria-live', 'polite')
    expect(notice).toHaveTextContent('Exam timetables are in.')
    expect(screen.getByRole('link', { name: 'Read more' })).toHaveAttribute('href', '/changelog')
  })

  it('offers a dismiss button only when it can be dismissed', async () => {
    const onDismiss = vi.fn()
    const { rerender } = render(<Notice tone="maintenance">Down at 22:00.</Notice>)
    expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull()

    rerender(
      <Notice tone="announcement" onDismiss={onDismiss}>
        New feature.
      </Notice>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))

    expect(onDismiss).toHaveBeenCalledTimes(1)
  })
})
