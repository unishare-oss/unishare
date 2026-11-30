import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SiteNoticeEntity } from '@/src/lib/api/generated/unishareAPI.schemas'

const mocks = vi.hoisted(() => ({
  notices: [] as SiteNoticeEntity[],
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))

vi.mock('@/src/lib/api/generated/admin/admin', () => ({
  getAdminNoticesControllerFindAllQueryKey: () => ['/api/admin/notices'],
  useAdminNoticesControllerFindAll: () => ({
    data: mocks.isError || mocks.isLoading ? undefined : mocks.notices,
    isLoading: mocks.isLoading,
    isError: mocks.isError,
    refetch: mocks.refetch,
  }),
  useAdminNoticesControllerCreate: () => ({ mutateAsync: vi.fn() }),
  useAdminNoticesControllerUpdate: () => ({ mutate: mocks.update, isPending: false }),
  useAdminNoticesControllerRemove: () => ({ mutate: mocks.remove, isPending: false }),
}))
vi.mock('@/src/lib/api/generated/universities/universities', () => ({
  useUniversitiesControllerFindAll: () => ({
    data: [{ id: 'u-kmutt', name: 'KMUTT University', shortName: 'KMUTT' }],
  }),
}))

const { default: AdminNoticesPage } = await import('./page')

const hour = 60 * 60 * 1000
const live: SiteNoticeEntity = {
  id: 'n-live',
  kind: 'MAINTENANCE',
  message: 'Down tonight',
  universityId: 'u-kmutt',
  startsAt: new Date(Date.now() - hour).toISOString(),
}
const ended: SiteNoticeEntity = {
  id: 'n-ended',
  kind: 'ANNOUNCEMENT',
  message: 'Old news',
  startsAt: new Date(Date.now() - 3 * hour).toISOString(),
  endsAt: new Date(Date.now() - hour).toISOString(),
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AdminNoticesPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mocks.notices = []
  mocks.isLoading = false
  mocks.isError = false
  mocks.refetch.mockReset()
  mocks.update.mockReset()
  mocks.remove.mockReset()
})
afterEach(cleanup)

describe('AdminNoticesPage', () => {
  it('says so when there are no notices', () => {
    renderPage()
    expect(screen.getByText('No notices yet')).toBeInTheDocument()
  })

  it('shows a spinner, not the empty state, while loading', () => {
    mocks.isLoading = true
    renderPage()
    expect(screen.getByRole('status', { name: 'Loading notices' })).toBeInTheDocument()
    expect(screen.queryByText('No notices yet')).not.toBeInTheDocument()
  })

  it('shows a load error with a retry, not the empty state', async () => {
    mocks.isError = true
    renderPage()
    expect(screen.getByText('Could not load the notices.')).toBeInTheDocument()
    expect(screen.queryByText('No notices yet')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(mocks.refetch).toHaveBeenCalled()
  })

  it('offers only delete for a scheduled notice', () => {
    mocks.notices = [
      { ...live, id: 'n-later', startsAt: new Date(Date.now() + hour).toISOString() },
    ]
    renderPage()
    expect(screen.getByText('scheduled')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'End now' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
  })

  it('lists notices with their status and audience', () => {
    mocks.notices = [live, ended]
    renderPage()
    const [liveRow, endedRow] = screen.getAllByRole('listitem')
    expect(within(liveRow).getByText('live')).toBeInTheDocument()
    expect(within(liveRow).getByText('KMUTT')).toBeInTheDocument()
    expect(within(endedRow).getByText('ended')).toBeInTheDocument()
    expect(within(endedRow).getByText('Everyone')).toBeInTheDocument()
    expect(within(endedRow).queryByRole('button', { name: 'End now' })).not.toBeInTheDocument()
  })

  it('ends a live notice by setting its end to now', async () => {
    mocks.notices = [live]
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'End now' }))
    expect(mocks.update).toHaveBeenCalledWith({
      id: 'n-live',
      data: { endsAt: expect.any(String) },
    })
    const endsAt = new Date(mocks.update.mock.calls[0][0].data.endsAt).getTime()
    expect(Math.abs(endsAt - Date.now())).toBeLessThan(5000)
  })

  it('deletes only after confirming', async () => {
    mocks.notices = [live]
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(mocks.remove).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(mocks.remove).toHaveBeenCalledWith({ id: 'n-live' })
  })
})
