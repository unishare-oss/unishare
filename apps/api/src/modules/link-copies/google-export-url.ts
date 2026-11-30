const DOCS_EXPORTS = {
  document: { suffix: 'export?format=pdf', extension: 'pdf' },
  presentation: { suffix: 'export/pdf', extension: 'pdf' },
  spreadsheets: { suffix: 'export?format=xlsx', extension: 'xlsx' },
} as const

const GOOGLE_FILE_ID = /^[A-Za-z0-9_-]+$/

export function googleExportUrl(value: string): string | null {
  return getGoogleExport(value)?.url ?? null
}

export function getGoogleExport(value: string): { url: string; extension?: 'pdf' | 'xlsx' } | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null

  if (url.hostname === 'docs.google.com') {
    const [, product, id] =
      url.pathname.match(
        /^\/(document|presentation|spreadsheets)(?:\/u\/\d+)?\/d\/(?!e\/)([^/]+)/,
      ) ?? []
    if (!id || !GOOGLE_FILE_ID.test(id)) return null
    const { suffix, extension } = DOCS_EXPORTS[product as keyof typeof DOCS_EXPORTS]
    return { url: `https://docs.google.com/${product}/d/${id}/${suffix}`, extension }
  }

  if (url.hostname === 'drive.google.com') {
    const id =
      url.pathname === '/open'
        ? url.searchParams.get('id')
        : url.pathname.match(/^\/file\/d\/([^/]+)/)?.[1]
    if (id && GOOGLE_FILE_ID.test(id)) {
      return { url: `https://drive.google.com/uc?export=download&id=${id}` }
    }
  }
  return null
}
