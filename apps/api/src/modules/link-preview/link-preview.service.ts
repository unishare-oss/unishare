import { BadRequestException, Injectable } from '@nestjs/common'
import { getPreviewFromContent } from 'link-preview-js'
import { LinkCopyReason, LinkFetchError } from './link-fetch-error'
import { safeFetch, validateSafeFetchUrl, type SafeFetchResult } from './safe-fetch'

const TIMEOUT_MS = 4000
// A page's metadata is in its <head>, which fits well inside this.
const MAX_BYTES = 512 * 1024
const USER_AGENT = 'Mozilla/5.0 (compatible; Unishare/1.0)'

/**
 * Title, description and image for a web page, fetched server-side so the browser never contacts
 * an arbitrary site just to draw a preview.
 *
 * The shared fetch owns URL validation, address checks, DNS pinning and redirect handling.
 * Previews still consume only the first 512 KB, matching the endpoint's historical behavior.
 */
@Injectable()
export class LinkPreviewService {
  async getLinkPreview(url: string) {
    const parsed = this.parse(url)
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
