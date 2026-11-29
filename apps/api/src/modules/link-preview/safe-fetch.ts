import * as dns from 'dns'
import { isIP } from 'net'
import { PassThrough, type Readable } from 'stream'
import { isPublicAddress } from './address-policy'
import { fetchPinned, type PinnedTarget } from './pinned-request'
import { LinkCopyReason, LinkFetchError } from './link-fetch-error'

export interface SafeFetchOptions {
  allowedTypes?: string[]
  maxBytes: number
  timeoutMs: number
  headers?: Record<string, string>
  /** Link previews intentionally read the first 512 KB even when the response declares more. */
  allowPreviewPrefixBeyondDeclaredLength?: boolean
}

export interface SafeFetchResult {
  status: number
  headers: Record<string, string>
  finalUrl: string
  hops: string[]
  body: Readable
}

// http to https and a short link are the usual chains; anything longer is not worth following.
const MAX_REDIRECTS = 3
const MAX_URL_LENGTH = 2000
const REDIRECTS = new Set([301, 302, 303, 307, 308])

export function validateSafeFetchUrl(value: string, forRedirect = false): URL {
  if (value.length > MAX_URL_LENGTH) {
    throw invalidUrlError('URL too long', forRedirect)
  }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw invalidUrlError('Invalid URL', forRedirect)
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw invalidUrlError('Only http and https URLs are allowed', forRedirect)
  }
  if (url.username || url.password) {
    throw invalidUrlError('URL not allowed', forRedirect)
  }
  return url
}

/** Fetches a public HTTP(S) resource, pinning every connection to a checked DNS answer. */
export async function safeFetch(url: string, options: SafeFetchOptions): Promise<SafeFetchResult> {
  let current = validateSafeFetchUrl(url)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs)
  const hops: string[] = []
  let returnedBody = false
  try {
    for (let redirectCount = 0; ; redirectCount++) {
      if (controller.signal.aborted) {
        throw new LinkFetchError(LinkCopyReason.timeout)
      }
      const target = await resolvePublicTarget(current, controller.signal)
      const response = await fetchPinned(current, target, {
        headers: options.headers ?? {},
        signal: controller.signal,
      })
      if (controller.signal.aborted) {
        response.body.destroy()
        throw new LinkFetchError(LinkCopyReason.timeout)
      }
      const body = response.body
      if (REDIRECTS.has(response.status)) {
        body.destroy()
        if (redirectCount >= MAX_REDIRECTS) throw new LinkFetchError(LinkCopyReason.redirects)
        const location = response.headers.location
        if (!location) throw new LinkFetchError(LinkCopyReason.unreachable)
        try {
          current = validateSafeFetchUrl(new URL(location, current).href, true)
        } catch (error) {
          if (error instanceof LinkFetchError) throw error
          throw new LinkFetchError(LinkCopyReason.unreachable)
        }
        hops.push(current.href)
        continue
      }

      const contentType = response.headers['content-type'] ?? ''
      if (
        response.status >= 200 &&
        response.status < 300 &&
        options.allowedTypes !== undefined &&
        !options.allowedTypes.some((type) =>
          new RegExp(`\\b${escapeRegExp(type)}\\b`, 'i').test(contentType),
        )
      ) {
        body.destroy()
        throw new LinkFetchError(LinkCopyReason.wrong_type)
      }
      const contentLength = Number(response.headers['content-length'])
      if (
        !options.allowPreviewPrefixBeyondDeclaredLength &&
        Number.isFinite(contentLength) &&
        contentLength > options.maxBytes
      ) {
        body.destroy()
        throw new LinkFetchError(LinkCopyReason.too_large)
      }

      const bounded = boundBody(body, options.maxBytes)
      const timeoutBody = () => bounded.destroy(new LinkFetchError(LinkCopyReason.timeout))
      controller.signal.addEventListener('abort', timeoutBody, { once: true })
      if (controller.signal.aborted) timeoutBody()
      bounded.once('close', () => controller.signal.removeEventListener('abort', timeoutBody))
      bounded.once('close', () => clearTimeout(timeout))
      returnedBody = true
      return {
        status: response.status,
        headers: response.headers,
        finalUrl: current.href,
        hops,
        body: bounded,
      }
    }
  } catch (error) {
    if (controller.signal.aborted) throw new LinkFetchError(LinkCopyReason.timeout)
    throw error instanceof LinkFetchError ? error : new LinkFetchError(LinkCopyReason.unreachable)
  } finally {
    if (!returnedBody) clearTimeout(timeout)
  }
}

function invalidUrlError(message: string, forRedirect: boolean): LinkFetchError {
  return forRedirect
    ? new LinkFetchError(LinkCopyReason.blocked, undefined, message)
    : new LinkFetchError(LinkCopyReason.blocked, message)
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function boundBody(source: Readable, maxBytes: number): Readable {
  const bounded = new PassThrough({ readableHighWaterMark: 1, writableHighWaterMark: 1 })
  bounded.on('error', () => undefined)
  bounded.once('close', () => source.destroy())
  void (async () => {
    let received = 0
    try {
      for await (const value of source) {
        const chunk = Buffer.from(value)
        const room = maxBytes - received
        received += chunk.length
        if (chunk.length > room) {
          if (room > 0) await writeWithBackpressure(bounded, chunk.subarray(0, room))
          bounded.destroy(new LinkFetchError(LinkCopyReason.too_large))
          return
        }
        await writeWithBackpressure(bounded, chunk)
      }
      bounded.end()
    } catch (error) {
      if (!bounded.destroyed) {
        bounded.destroy(
          error instanceof LinkFetchError ? error : new LinkFetchError(LinkCopyReason.unreachable),
        )
      }
    }
  })()
  return bounded
}

function writeWithBackpressure(stream: PassThrough, chunk: Buffer): Promise<void> {
  if (stream.destroyed) return Promise.resolve()
  if (stream.write(chunk)) return Promise.resolve()
  return new Promise((resolve) => {
    const finish = () => {
      stream.removeListener('drain', finish)
      stream.removeListener('close', finish)
      resolve()
    }
    stream.once('drain', finish)
    stream.once('close', finish)
  })
}

async function resolvePublicTarget(url: URL, signal: AbortSignal): Promise<PinnedTarget> {
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (host.toLowerCase() === 'localhost' || host.toLowerCase().endsWith('.localhost')) {
    throw new LinkFetchError(LinkCopyReason.blocked)
  }
  const literal = isIP(host)
  if (literal) {
    if (!isPublicAddress(host)) throw new LinkFetchError(LinkCopyReason.blocked)
    return { address: host, family: literal as 4 | 6 }
  }
  let onAbort: (() => void) | undefined
  try {
    const addresses = await Promise.race([
      dns.promises.lookup(host, { all: true, verbatim: true }),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(new LinkFetchError(LinkCopyReason.timeout))
        signal.addEventListener('abort', onAbort, { once: true })
      }),
    ])
    if (!addresses.length || !addresses.every((address) => isPublicAddress(address.address))) {
      throw new LinkFetchError(LinkCopyReason.blocked)
    }
    return { address: addresses[0].address, family: addresses[0].family as 4 | 6 }
  } catch (error) {
    if (error instanceof LinkFetchError) throw error
    throw new LinkFetchError(
      LinkCopyReason.unreachable,
      'DNS lookup failed',
      'Could not resolve host',
    )
  } finally {
    if (onAbort) signal.removeEventListener('abort', onAbort)
  }
}
