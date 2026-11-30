import { BadRequestException, Injectable, Optional } from '@nestjs/common'
import { getPreviewFromContent } from 'link-preview-js'
import { LinkPreviewCache } from './link-preview.cache'
import { boundPreview, MAX_CACHED_PREVIEW_BYTES } from './bounded-preview'
import { LinkCopyReason, LinkFetchError } from './link-fetch-error'
import { safeFetch, validateSafeFetchUrl, type SafeFetchResult } from './safe-fetch'

const TIMEOUT_MS = 4000
// A page's metadata is in its <head>, but some heads are mostly inline script: Gemini's share
// pages put their og: tags about 850 KB in. Still bounded, and the 4 s timeout caps slow ones.
const MAX_BYTES = 1024 * 1024
const USER_AGENT = 'Mozilla/5.0 (compatible; Unishare/1.0)'

/**
 * Title, description and image for a web page, fetched server-side so the browser never contacts
 * an arbitrary site just to draw a preview.
 *
 * The shared fetch owns URL validation, address checks, DNS pinning and redirect handling.
 * Previews still consume only the first 1 MB, whatever the response declares.
 *
 * Results are cached, failures too for a shorter time (see `LinkPreviewCache`). A hit makes no
 * request at all, so the address checks only matter on a miss, when the page is actually fetched.
 */
@Injectable()
export class LinkPreviewService {
  constructor(@Optional() private readonly cache?: LinkPreviewCache) {}

  async getLinkPreview(url: string) {
    const parsed = this.parse(url)
    const key = parsed.href

    const cached = await this.cache?.get(key)
    // Cut on the way out too: entries cached before the limits existed can be up to 1 MB.
    if (cached?.ok) {
      return boundPreview(cached.preview as Awaited<ReturnType<typeof getPreviewFromContent>>)
    }
    if (cached) throw new BadRequestException(cached.message)

    try {
      const preview = boundPreview(await this.fetchPreview(parsed))
      if (Buffer.byteLength(JSON.stringify(preview)) <= MAX_CACHED_PREVIEW_BYTES) {
        await this.cache?.set(key, { ok: true, preview })
      }
      return preview
    } catch (err) {
      if (err instanceof BadRequestException) {
        await this.cache?.set(key, { ok: false, message: err.message })
      }
      throw err
    }
  }

  private async fetchPreview(parsed: URL) {
    let page: SafeFetchResult
    try {
      page = await safeFetch(parsed.href, {
        allowedTypes: ['text/html', 'application/xhtml+xml'],
        maxBytes: MAX_BYTES,
        timeoutMs: TIMEOUT_MS,
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml' },
        allowPreviewPrefixBeyondDeclaredLength: true,
      })
    } catch (error) {
      if (error instanceof LinkFetchError) {
        if (error.reason === LinkCopyReason.blocked) {
          throw new BadRequestException(error.previewMessage ?? 'URL not allowed')
        }
        if (error.reason === LinkCopyReason.redirects)
          throw new BadRequestException('Too many redirects')
        if (error.reason === LinkCopyReason.wrong_type)
          throw new BadRequestException('No preview for this link')
        if (error.previewMessage) throw new BadRequestException(error.previewMessage)
      }
      throw new BadRequestException('Could not fetch link preview')
    }
    if (page.status < 200 || page.status >= 300) {
      page.body.destroy()
      throw new BadRequestException('Could not fetch link preview')
    }
    const chunks: Buffer[] = []
    try {
      for await (const chunk of page.body) chunks.push(Buffer.from(chunk))
    } catch (error) {
      // safeFetch reports overflow, while previews deliberately retain the bounded prefix.
      if (!(error instanceof LinkFetchError && error.reason === LinkCopyReason.too_large)) {
        throw new BadRequestException('Could not fetch link preview')
      }
    }
    return getPreviewFromContent({
      url: page.finalUrl,
      status: page.status,
      headers: page.headers,
      data: Buffer.concat(chunks).toString('utf8'),
    }).catch(() => {
      throw new BadRequestException('Could not fetch link preview')
    })
  }

  private parse(url: string): URL {
    if (!url) throw new BadRequestException('url is required')
    try {
      return validateSafeFetchUrl(url)
    } catch (error) {
      if (error instanceof LinkFetchError) throw new BadRequestException(error.message)
      throw error
    }
  }
}
