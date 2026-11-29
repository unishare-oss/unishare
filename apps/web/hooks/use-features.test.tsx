import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

const mocks = vi.hoisted(() => ({ data: undefined as unknown, options: undefined as unknown }))

vi.mock('@/src/lib/api/generated/config/config', () => ({
  useAppConfigControllerGet: (options: { query: { select: (r: unknown) => unknown } }) => {
    mocks.options = options
    return { data: mocks.data === undefined ? undefined : options.query.select(mocks.data) }
  },
}))

const { useFeatures } = await import('./use-features')

describe('useFeatures', () => {
  it('assumes everything but MCP is on until the config arrives', () => {
    mocks.data = undefined
    const { result } = renderHook(() => useFeatures())

    expect(result.current).toEqual({
      decks: true,
      deckWebSearch: true,
      aiChat: true,
      linkPreviews: true,
      mcp: false,
    })
  })

  it("uses the deployment's flags once they arrive", () => {
    const features = {
      decks: false,
      deckWebSearch: false,
      aiChat: true,
      linkPreviews: true,
      mcp: true,
    }
    mocks.data = { data: { features } }
    const { result } = renderHook(() => useFeatures())

    expect(result.current).toEqual(features)
  })

  it('fetches once a visit and does not retry', () => {
    renderHook(() => useFeatures())

    expect(mocks.options).toMatchObject({ query: { staleTime: Infinity, retry: false } })
  })
})
