import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { COMMENT_LIMITS } from '@unishare/config'
import { ActionCard } from '@/components/assistant/assistant-action-card'
import type { PendingAction } from '@/hooks/use-assistant'

const comment: PendingAction = {
  id: 'a1',
  summary: 'Comment “Thanks!” on Week 1',
  confirmLabel: 'Post comment',
  editable: [
    {
      key: 'body',
      label: 'Comment',
      value: 'Thanks!',
      maxLength: COMMENT_LIMITS.contentMax,
      required: true,
      multiline: true,
    },
  ],
}

const request: PendingAction = {
  id: 'a2',
  summary: 'Ask for “Hash tables” in CSC209',
  confirmLabel: 'Send request',
  editable: [
    {
      key: 'title',
      label: 'What you need',
      value: 'Hash tables',
      maxLength: 200,
      required: true,
      multiline: false,
    },
    {
      key: 'description',
      label: 'Details',
      value: 'Week 5',
      maxLength: 2000,
      required: false,
      multiline: true,
    },
  ],
}

const setup = (action: PendingAction) => {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  render(<ActionCard action={action} onConfirm={onConfirm} onCancel={onCancel} />)
  return { onConfirm, onCancel }
}

describe('ActionCard', () => {
  it('names the button after what it does, and keeps Not now', () => {
    const { onCancel } = setup(comment)
    expect(screen.getByRole('button', { name: 'Post comment' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Do it' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(onCancel).toHaveBeenCalled()
  })

  it('shows the reaction’s own icon on a reaction button, and the button keeps its words', () => {
    setup({
      id: 'a5',
      summary: 'React Love to Week 1',
      confirmLabel: 'React Love',
      confirmIcon: 'reaction:LOVE',
      editable: [],
    })

    const button = screen.getByRole('button', { name: 'React Love' })
    expect(button.querySelector('svg')?.getAttribute('class')).toContain('lucide-heart')
    // The icon is decoration: the accessible name is still just the words.
    expect(button.textContent).toBe('React Love')
  })

  it('has no icon on a card that does not name one', () => {
    setup(comment)
    expect(screen.getByRole('button', { name: 'Post comment' }).querySelector('svg')).toBeNull()
  })

  it('falls back to Do it for a card with no button words', () => {
    setup({ id: 'a0', summary: 'Save Week 1', confirmLabel: '', editable: [] })
    expect(screen.getByRole('button', { name: 'Do it' })).toBeTruthy()
  })

  it('confirms with no edits when nothing was changed', () => {
    const { onConfirm } = setup(comment)
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }))
    expect(onConfirm).toHaveBeenCalledWith(undefined)
  })

  it('sends only the words the student changed', () => {
    const { onConfirm } = setup(request)
    fireEvent.change(screen.getByLabelText('Details'), { target: { value: 'Week 5 and 6' } })
    expect(screen.getByText(/you changed the words/i)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))

    expect(onConfirm).toHaveBeenCalledWith({ description: 'Week 5 and 6' })
  })

  it('lets an optional field be emptied, and sends it empty', () => {
    const { onConfirm } = setup(request)
    fireEvent.change(screen.getByLabelText('Details'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(onConfirm).toHaveBeenCalledWith({ description: '' })
  })

  it('will not confirm a required field with nothing in it', () => {
    const { onConfirm } = setup(comment)
    fireEvent.change(screen.getByLabelText('Comment'), { target: { value: '   ' } })

    const button = screen.getByRole('button', { name: 'Post comment' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(screen.getByLabelText('Comment').getAttribute('aria-invalid')).toBe('true')
    fireEvent.click(button)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('counts and cuts text in characters, as the API does, so an emoji is one', () => {
    setup(comment)
    const box = screen.getByLabelText('Comment') as HTMLTextAreaElement

    const emoji = '😀'.repeat(COMMENT_LIMITS.contentMax)
    fireEvent.change(box, { target: { value: emoji } })
    expect(Array.from(box.value)).toHaveLength(COMMENT_LIMITS.contentMax)
    expect(
      screen.getByText(`${COMMENT_LIMITS.contentMax}/${COMMENT_LIMITS.contentMax}`),
    ).toBeTruthy()

    fireEvent.change(box, { target: { value: `${emoji}😀😀` } })
    expect(Array.from(box.value)).toHaveLength(COMMENT_LIMITS.contentMax)
  })
})
