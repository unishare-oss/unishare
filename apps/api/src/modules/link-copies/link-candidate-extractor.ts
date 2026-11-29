import { extractUrlsFromText, normalizeHost, normalizeLinkUrl } from './link-candidate-url'

const FILE_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'xls',
  'xlsx',
  'odt',
  'odp',
  'ods',
  'epub',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
])

interface LinkCandidateHosts {
  appHosts: string[]
  storageHosts: string[]
}

export function extractFileCandidates(
  post: { externalUrl?: string | null; description?: string | null },
  hosts: LinkCandidateHosts,
): string[] {
  const raw = [post.externalUrl ?? '', ...extractUrlsFromText(post.description)]
  const ignoredHosts = new Set([...hosts.appHosts, ...hosts.storageHosts].map(normalizeHost))
  const seen = new Set<string>()
  const candidates: string[] = []
  for (const value of raw) {
    const normalized = normalizeLinkUrl(value)
    if (!normalized) continue
    const url = new URL(normalized)
    if (ignoredHosts.has(url.hostname)) continue
    if (url.hostname.endsWith('.google.com')) {
      // US-108 owns Google export handling; retaining this seam avoids treating Google links as articles.
      if (
        !/docs\.google\.com\/(document|presentation|spreadsheets)\/d\//i.test(url.href) &&
        !/drive\.google\.com\/file\/d\//i.test(url.href)
      )
        continue
    } else if (!FILE_EXTENSIONS.has(url.pathname.split('.').pop()?.toLowerCase() ?? '')) continue
    if (seen.has(normalized)) continue
    seen.add(normalized)
    candidates.push(normalized)
    if (candidates.length === 3) break
  }
  return candidates
}
