import { googleExportUrl } from './google-export-url'
import { extractUrlsFromText, normalizeHost, normalizeLinkUrl } from './link-candidate-url'
import { LINK_COPY_MAX_CANDIDATES } from './link-copies.constants'
import type { LinkCopySource } from './link-copy-request'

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
  post: LinkCopySource,
  hosts: LinkCandidateHosts,
  limit = LINK_COPY_MAX_CANDIDATES,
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
      if (!googleExportUrl(normalized)) continue
    } else if (!FILE_EXTENSIONS.has(url.pathname.split('.').pop()?.toLowerCase() ?? '')) continue
    if (seen.has(normalized)) continue
    seen.add(normalized)
    candidates.push(normalized)
    if (candidates.length === limit) break
  }
  return candidates
}
