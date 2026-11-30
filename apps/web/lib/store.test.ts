import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  localStorage.removeItem('unishare-ui')
  vi.resetModules()
})

describe('document view preference', () => {
  it('defaults to Original and remembers Reading view across hydration', async () => {
    const { useUIStore } = await import('./store')
    expect(useUIStore.getState().documentView).toBe('original')

    useUIStore.getState().setDocumentView('reading')
    vi.resetModules()

    const reloaded = (await import('./store')).useUIStore
    expect(reloaded.getState().documentView).toBe('original')
    await reloaded.persist.rehydrate()
    expect(reloaded.getState().documentView).toBe('reading')
  })
})
