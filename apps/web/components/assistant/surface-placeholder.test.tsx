import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { TAKING_LONGER_AFTER_MS } from '@/components/ai/ai-message'
import { SurfacePlaceholder } from '@/components/assistant/surface-placeholder'

describe('SurfacePlaceholder', () => {
  afterEach(() => vi.useRealTimers())

  it.each([
    ['practice_quiz', 'Writing practice questions…'],
    ['flashcards', 'Making flashcards…'],
  ] as const)('says what is being made while a %s is written', (kind, words) => {
    render(<SurfacePlaceholder kind={kind} />)
    expect(screen.getByRole('status').textContent).toContain(words)
  })

  it('shows the shape of a card, so the gap under the reply is not empty', () => {
    const { container } = render(<SurfacePlaceholder kind="practice_quiz" />)
    expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(1)
  })

  it('keeps the pictures out of what a screen reader hears', () => {
    const { container } = render(<SurfacePlaceholder kind="flashcards" />)
    const bars = container.querySelector('[aria-hidden="true"]')
    expect(bars?.querySelector('[data-slot="skeleton"]')).not.toBeNull()
  })

  it('says it is taking longer than usual once the wait runs long, and not before', () => {
    vi.useFakeTimers()
    render(<SurfacePlaceholder kind="practice_quiz" />)

    act(() => {
      vi.advanceTimersByTime(TAKING_LONGER_AFTER_MS - 1)
    })
    expect(screen.getByRole('status').textContent).toContain('Writing practice questions…')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.getByRole('status').textContent).toContain('Taking longer than usual')
    // The screen reader's name changes with it, so the news is heard and not only seen.
    expect(screen.getByRole('status').getAttribute('aria-label')).toContain('Taking longer')
  })
})
