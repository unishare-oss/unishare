import { BadRequestException, Injectable, Optional } from '@nestjs/common'
import { getPreviewFromContent } from 'link-preview-js'
import * as dns from 'dns'
import { isIP } from 'net'
import { isPublicAddress } from './address-policy'
import { LinkPreviewCache } from './link-preview.cache'
import { fetchPinned, type PinnedTarget } from './pinned-request'

const MAX_URL_LENGTH = 2000
// http to https and a short link are the usual chains; anything longer is not worth following.
const MAX_REDIRECTS = 3
const TIMEOUT_MS = 4000
// A page's metadata is in its <head>, but some heads are mostly inline script: Gemini's share
// pages put their og: tags about 850 KB in. Still bounded, and the 4 s timeout caps slow ones.
const MAX_BYTES = 1024 * 1024
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const USER_AGENT = 'Mozilla/5.0 (compatible; Unishare/1.0)'

/**
 * Title, description and image for a web page, fetched server-side so the browser never contacts
 * an arbitrary site just to draw a preview.
 *
 * Every hop is checked before it is fetched, the first and each redirect alike:
 * - http or https only, and a URL of reasonable length;
 * - every address the name resolves to must be public (see `isPublicAddress`), so one private
 *   answer among public ones refuses the lot;
 * - the request then goes to the checked address itself (`fetchPinned`), never to a second DNS
 *   answer, so the name cannot be switched to an internal address between check and fetch.
 *
 * Only HTML is previewed, and only so much of it is read.
 *
 * Results are cached, failures too for a shorter time (see `LinkPreviewCache`). A hit makes no
 * request at all, so the address checks only matter on a miss, when the page is actually fetched.
 */
@Injectable()
export class LinkPreviewService {
  constructor(@Optional() private readonly cache?: LinkPreviewCache) {}

  async getLinkPreview(url: string) {
    const start = this.parse(url)
    const key = start.href

    const cached = await this.cache?.get(key)
    if (cached?.ok) return cached.preview as Awaited<ReturnType<typeof getPreviewFromContent>>
    if (cached) throw new BadRequestException(cached.message)

    try {
      const preview = await this.fetchPreview(start)
      await this.cache?.set(key, { ok: true, preview })
      return preview
    } catch (err) {
      if (err instanceof BadRequestException) {
        await this.cache?.set(key, { ok: false, message: err.message })
      }
      throw err
    }
  }

  private async fetchPreview(start: URL) {
    let current = start

    for (let hop = 0; ; hop++) {
      const target = await this.checkedTarget(current)
      const page = await fetchPinned(current, target, {
        timeoutMs: TIMEOUT_MS,
        maxBytes: MAX_BYTES,
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml' },
      }).catch(() => {
        throw new BadRequestException('Could not fetch link preview')
      })

      if (REDIRECT_STATUSES.has(page.status)) {
        if (hop >= MAX_REDIRECTS) throw new BadRequestException('Too many redirects')
        const location = page.headers.location
        if (!location) throw new BadRequestException('Could not fetch link preview')
        let next: string
        try {
          next = new URL(location, current).href
        } catch {
          throw new BadRequestException('Could not fetch link preview')
        }
        current = this.parse(next)
        continue
      }

      if (page.status < 200 || page.status >= 300) {
        throw new BadRequestException('Could not fetch link preview')
      }
      if (!/\btext\/html\b|\bapplication\/xhtml\+xml\b/i.test(page.headers['content-type'] ?? '')) {
        throw new BadRequestException('No preview for this link')
      }

      return getPreviewFromContent({
        url: current.href,
        status: page.status,
        headers: page.headers,
        data: page.body,
      }).catch(() => {
        throw new BadRequestException('Could not fetch link preview')
      })
    }
  }

  private parse(url: string): URL {
    if (!url) throw new BadRequestException('url is required')
    if (url.length > MAX_URL_LENGTH) throw new BadRequestException('URL too long')

    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      throw new BadRequestException('Invalid URL')
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new BadRequestException('Only http and https URLs are allowed')
    }
    // Credentials in a link would be sent to the site; a preview has no business carrying them.
    if (parsed.username || parsed.password) throw new BadRequestException('URL not allowed')
    return parsed
  }

  /** The one address this hop will connect to, after every address for the name has passed. */
  private async checkedTarget(url: URL): Promise<PinnedTarget> {
    const host = url.hostname.replace(/^\[|\]$/g, '')
    if (host.toLowerCase() === 'localhost' || host.toLowerCase().endsWith('.localhost')) {
      throw new BadRequestException('URL not allowed')
    }

    const literal = isIP(host)
    if (literal) {
      if (!isPublicAddress(host)) throw new BadRequestException('URL not allowed')
      return { address: host, family: literal as 4 | 6 }
    }

    let addresses: dns.LookupAddress[]
    try {
      addresses = await dns.promises.lookup(host, { all: true, verbatim: true })
    } catch {
      throw new BadRequestException('Could not resolve host')
    }
    if (addresses.length === 0 || !addresses.every((a) => isPublicAddress(a.address))) {
      throw new BadRequestException('URL not allowed')
    }
    const [first] = addresses
    return { address: first.address, family: first.family as 4 | 6 }
  }
}
