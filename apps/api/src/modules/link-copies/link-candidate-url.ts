const URL_IN_TEXT = /https?:\/\/[^\s<>()"']+/gi
const TRAILING_PUNCTUATION = /[.,!?;:]+$/

export function extractUrlsFromText(text: string | null | undefined): string[] {
  return text?.match(URL_IN_TEXT) ?? []
}

export function normalizeLinkUrl(value: string): string | null {
  try {
    const url = new URL(value.replace(TRAILING_PUNCTUATION, ''))
    if (!['http:', 'https:'].includes(url.protocol)) return null
    url.hostname = url.hostname.toLowerCase()
    url.pathname = url.pathname.replace(
      /\.([^.\/]+)$/,
      (_match, extension: string) => `.${extension.toLowerCase()}`,
    )
    url.hash = ''
    for (const key of [...url.searchParams.keys()]) {
      if (key.toLowerCase().startsWith('utm_')) url.searchParams.delete(key)
    }
    return url.href
  } catch {
    return null
  }
}

export function normalizeHost(host: string): string {
  try {
    return new URL(host.includes('://') ? host : `https://${host}`).hostname.toLowerCase()
  } catch {
    return host.toLowerCase()
  }
}
