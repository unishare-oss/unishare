import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('@/src/lib/api/generated/universities/universities', () => ({
  useUniversitiesControllerFindAll: () => ({
    data: [{ id: 'u-kmutt', name: 'KMUTT University', shortName: 'KMUTT' }],
  }),
}))

const { NoticeFormDialog, toCreateNoticeDto } = await import('./notice-form-dialog')

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.releasePointerCapture = () => {}
  Element.prototype.scrollIntoView = () => {}
})
afterEach(cleanup)

describe('NoticeFormDialog', () => {
  it('publishes an announcement for everyone, starting now, with no end', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const onClose = vi.fn()
    render(<NoticeFormDialog open onClose={onClose} onSubmit={onSubmit} />)

    await userEvent.type(screen.getByLabelText('Message'), 'Exam timetables are out')
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        kind: 'ANNOUNCEMENT',
        message: 'Exam timetables are out',
      }),
    )
    expect(onClose).toHaveBeenCalled()
  })

  it('sends maintenance to one university', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(<NoticeFormDialog open onClose={vi.fn()} onSubmit={onSubmit} />)

    await userEvent.click(screen.getByRole('combobox', { name: 'Kind' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Maintenance' }))
    await userEvent.click(screen.getByRole('combobox', { name: 'Shown to' }))
    await userEvent.click(await screen.findByRole('option', { name: 'KMUTT' }))
    await userEvent.type(screen.getByLabelText('Message'), 'Down tonight')
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        kind: 'MAINTENANCE',
        message: 'Down tonight',
        universityId: 'u-kmutt',
      }),
    )
  })

  it('refuses a link that is not https', async () => {
    const onSubmit = vi.fn()
    render(<NoticeFormDialog open onClose={vi.fn()} onSubmit={onSubmit} />)

    await userEvent.type(screen.getByLabelText('Message'), 'Read this')
    await userEvent.type(screen.getByLabelText('Link (optional)'), 'http://example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    expect(await screen.findByText('Use a full https:// link')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('stays open when the save fails', async () => {
    const onClose = vi.fn()
    render(
      <NoticeFormDialog
        open
        onClose={onClose}
        onSubmit={vi.fn().mockRejectedValue(new Error('nope'))}
      />,
    )
    await userEvent.type(screen.getByLabelText('Message'), 'Read this')
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled())
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('toCreateNoticeDto', () => {
  const base = {
    kind: 'ANNOUNCEMENT' as const,
    message: 'Hello',
    linkUrl: '',
    linkLabel: '',
    universityId: 'ALL',
    startsAt: '',
    endsAt: '',
  }

  it('drops a link label without a link', () => {
    expect(toCreateNoticeDto({ ...base, linkLabel: 'More' })).toEqual({
      kind: 'ANNOUNCEMENT',
      message: 'Hello',
    })
  })

  it('sends local times as ISO instants', () => {
    const dto = toCreateNoticeDto({
      ...base,
      startsAt: '2026-12-01T09:00',
      endsAt: '2026-12-01T10:00',
    })
    expect(dto.startsAt).toBe(new Date('2026-12-01T09:00').toISOString())
    expect(dto.endsAt).toBe(new Date('2026-12-01T10:00').toISOString())
  })
})
