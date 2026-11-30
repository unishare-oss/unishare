import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAccountThemeAdapter } from './theme-adapter'

const signal = new AbortController().signal
const reply = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('createAccountThemeAdapter', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reads the account theme from the API envelope', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200, { data: { theme: 'theme-unishare' } }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(createAccountThemeAdapter().load(signal)).resolves.toBe('theme-unishare')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/uniauth/theme',
      expect.objectContaining({ method: 'GET', credentials: 'same-origin', cache: 'no-store' }),
    )
  })

  it('saves a theme with a POST', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(reply(200, { data: { theme: 'theme-catppuccin-mocha' } }))
    vi.stubGlobal('fetch', fetchMock)

    await createAccountThemeAdapter().save('theme-catppuccin-mocha', signal)
    const [, init] = fetchMock.mock.calls[0]
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ theme: 'theme-catppuccin-mocha' })
  })

  it('stops asking the server once it says the sign-in has to be renewed', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(401))
    vi.stubGlobal('fetch', fetchMock)
    const adapter = createAccountThemeAdapter()

    await expect(adapter.load(signal)).rejects.toThrow(/sign in again/i)
    await expect(adapter.load(signal)).rejects.toThrow(/sign in again/i)
    await expect(adapter.save('theme-unishare', signal)).rejects.toThrow(/sign in again/i)

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('keeps trying after a passing failure, which is not about the sign-in', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply(503))
      .mockResolvedValueOnce(reply(200, { data: { theme: null } }))
    vi.stubGlobal('fetch', fetchMock)
    const adapter = createAccountThemeAdapter()

    await expect(adapter.load(signal)).rejects.toThrow()
    await expect(adapter.load(signal)).resolves.toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('refuses a theme it does not know', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(200, { data: { theme: 'theme-nope' } })))
    await expect(createAccountThemeAdapter().load(signal)).rejects.toThrow(/invalid/i)
  })
})
