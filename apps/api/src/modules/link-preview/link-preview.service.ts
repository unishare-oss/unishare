import { BadRequestException, Injectable } from '@nestjs/common'
import { getLinkPreview } from 'link-preview-js'
import * as dns from 'dns'

/**
 * Title, description and image for a web page, fetched server-side so the browser never contacts
 * an arbitrary site just to draw a preview.
 *
 * Moved unchanged from ChatService so posts can use it too. The URL is checked before any fetch:
 * http or https only, and no loopback, private or link-local address, by name or after DNS lookup.
 */
@Injectable()
export class LinkPreviewService {
  async getLinkPreview(url: string) {
    if (!url) throw new BadRequestException('url is required')
    if (url.length > 2000) throw new BadRequestException('URL too long')

    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      throw new BadRequestException('Invalid URL')
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new BadRequestException('Only http and https URLs are allowed')
    }

    const hostname = parsed.hostname.toLowerCase()

    // Block private/loopback hostnames and IP literals
    const blockedHostnames = new Set(['localhost', '0.0.0.0'])
    const privateRanges = [
      /^127\./, // 127.0.0.0/8 loopback
      /^10\./, // 10.0.0.0/8 private
      /^172\.(1[6-9]|2\d|3[01])\./, // 172.16.0.0/12 private
      /^192\.168\./, // 192.168.0.0/16 private
      /^169\.254\./, // 169.254.0.0/16 link-local (cloud metadata)
      /^::1$/, // IPv6 loopback
      /^fc00:/, // IPv6 unique local
      /^fe80:/, // IPv6 link-local
    ]

    const isPrivate = (host: string) =>
      blockedHostnames.has(host) || privateRanges.some((r) => r.test(host))

    if (isPrivate(hostname)) throw new BadRequestException('URL not allowed')

    // DNS resolution check to block hostnames that resolve to private IPs
    try {
      const { address } = await dns.promises.lookup(hostname)
      if (isPrivate(address)) throw new BadRequestException('URL not allowed')
    } catch (err) {
      if (err instanceof BadRequestException) throw err
      throw new BadRequestException('Could not resolve host')
    }

    try {
      const data = await getLinkPreview(url, {
        timeout: 3000,
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; Unishare/1.0)' },
      })
      return data
    } catch {
      throw new BadRequestException('Could not fetch link preview')
    }
  }
}
