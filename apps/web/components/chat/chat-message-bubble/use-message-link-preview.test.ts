import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

const mocks = vi.hoisted(() => ({
  linkPreviews: true,
  query: { data: undefined as unknown, isLoading: false },
  enabled: undefined as boolean | undefined,
}))

vi.mock('@/hooks/use-features', () => ({
  useFeatures: () => ({ linkPreviews: mocks.linkPreviews }),
}))
vi.mock('@/src/lib/api/generated/chat/chat', () => ({
  useChatControllerGetLinkPreview: (_params: unknown, options: { query: { enabled: boolean } }) => {
    mocks.enabled = options.query.enabled
    return mocks.query
  },
}))

const { useMessageLinkPreview } = await import('./use-message-link-preview')
const CACHED = { data: { title: 'Heaps', url: 'https://visualgo.net' } }

describe('useMessageLinkPreview', () => {
  beforeEach(() => {
    mocks.linkPreviews = true
    mocks.query = { data: undefined, isLoading: false }
  })

  it('fetches and returns the preview for a link', () => {
    mocks.query.data = CACHED
    const { result } = renderHook(() => useMessageLinkPreview('https://visualgo.net'))

    expect(mocks.enabled).toBe(true)
    expect(result.current.preview).toEqual(CACHED.data)
  })

  it('fetches nothing for a message without a link', () => {
    renderHook(() => useMessageLinkPreview(null))

    expect(mocks.enabled).toBe(false)
  })

  it('shows no preview, cached or new, while link previews are off', () => {
    mocks.linkPreviews = false
    mocks.query = { data: CACHED, isLoading: true }
    const { result } = renderHook(() => useMessageLinkPreview('https://visualgo.net'))

    expect(mocks.enabled).toBe(false)
    expect(result.current).toEqual({ preview: null, isLoading: false })
  })
})
