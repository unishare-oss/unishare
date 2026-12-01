import { isThemeId, type ThemeAdapter, type ThemeId } from '@unishare-oss/unitheme'

/**
 * The account theme sync, over `/api/uniauth/theme`, as unitheme's own adapter does it, with one
 * change: once the API answers 401 (uniauth no longer accepts this sign-in), it stops asking.
 *
 * unitheme's provider re-reads the theme every minute and on every focus. A sign-in uniauth has
 * ended can only be fixed by signing in again, which reloads the page and makes a new adapter, so
 * until then each read would just fail again. The theme keeps working from the cookie meanwhile.
 */
export function createAccountThemeAdapter(endpoint = '/api/uniauth/theme'): ThemeAdapter {
  let signInNeeded = false

  async function request(signal?: AbortSignal, theme?: ThemeId): Promise<ThemeId | null> {
    if (signInNeeded) throw new Error('Sign in again to sync your theme')
    const response = await fetch(endpoint, {
      method: theme ? 'POST' : 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal,
      ...(theme
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ theme }) }
        : {}),
    })
    if (response.status === 401) {
      signInNeeded = true
      throw new Error('Sign in again to sync your theme')
    }
    if (!response.ok) throw new Error('Could not sync your theme. Try again.')
    const json = (await response.json()) as { data?: { theme?: unknown } }
    const data = json.data
    if (!data || (data.theme !== null && !isThemeId(data.theme))) {
      throw new Error('Invalid theme response')
    }
    return data.theme as ThemeId | null
  }

  return {
    load: (signal) => request(signal),
    save: async (theme, signal) => {
      await request(signal, theme)
    },
  }
}
