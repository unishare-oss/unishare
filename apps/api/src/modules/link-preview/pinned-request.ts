import * as http from 'http'
import * as https from 'https'
import type { LookupFunction } from 'net'
import * as zlib from 'zlib'
import { PassThrough, Transform, pipeline, type Readable } from 'stream'
import { LinkCopyReason, LinkFetchError } from './link-fetch-error'

export interface PinnedTarget {
  address: string
  family: 4 | 6
}

export interface FetchedPage {
  status: number
  headers: Record<string, string>
  body: Readable
}

export interface FetchOptions {
  headers: Record<string, string>
  signal: AbortSignal
}

const MAX_HEADER_BYTES = 64 * 1024

/** One GET to a checked address. Redirects and the total deadline belong to safeFetch. */
export function fetchPinned(
  url: URL,
  target: PinnedTarget,
  options: FetchOptions,
): Promise<FetchedPage> {
  if (options.signal.aborted) {
    return Promise.reject(new LinkFetchError(LinkCopyReason.timeout))
  }
  const client = url.protocol === 'https:' ? https : http
  const lookup: LookupFunction = (_hostname, lookupOptions, callback) => {
    if (lookupOptions.all) callback(null, [{ address: target.address, family: target.family }])
    else callback(null, target.address, target.family)
  }
  return new Promise((resolve, reject) => {
    let settled = false
    let response: http.IncomingMessage | undefined
    const body = new PassThrough()
    // Keep the error observed even if the caller has not attached its stream reader yet.
    body.on('error', () => undefined)
    const request = client.request(
      url,
      {
        method: 'GET',
        headers: { ...options.headers, 'accept-encoding': 'gzip, deflate, br' },
        // Node's default is 16 KB, and Google pages alone send about 26 KB of headers (policies,
        // cookies, client hints). Still bounded, so a hostile server cannot stream headers forever.
        maxHeaderSize: MAX_HEADER_BYTES,
        lookup,
      },
      (incoming) => {
        response = incoming
        const headers: Record<string, string> = {}
        for (const [key, value] of Object.entries(incoming.headers)) {
          if (value !== undefined) headers[key] = Array.isArray(value) ? value.join(', ') : value
        }
        const encoding = headers['content-encoding']
        const decoder =
          encoding === 'gzip'
            ? zlib.createGunzip()
            : encoding === 'deflate'
              ? zlib.createInflate()
              : encoding === 'br'
                ? zlib.createBrotliDecompress()
                : null
        const source = decoder ? incoming.pipe(decoder) : incoming
        const bridge = new Transform({
          transform(chunk, _encoding, callback) {
            callback(null, chunk)
          },
        })
        bridge.pipe(body)
        bridge.once('error', (error) => body.destroy(asFetchError(error, options.signal)))
        pipeline(source as Readable, bridge, (error) => {
          if (error && !bridge.destroyed) bridge.destroy(error)
        })
        incoming.once('aborted', () => body.destroy(new LinkFetchError(LinkCopyReason.unreachable)))
        settled = true
        resolve({ status: incoming.statusCode ?? 0, headers, body })
      },
    )
    const abort = () => {
      const timeoutError = new LinkFetchError(LinkCopyReason.timeout)
      if (!response && !settled) {
        settled = true
        reject(timeoutError)
        request.destroy(timeoutError)
        return
      }
      body.destroy(timeoutError)
    }
    options.signal.addEventListener('abort', abort, { once: true })
    body.once('close', () => {
      options.signal.removeEventListener('abort', abort)
      response?.destroy()
      request.destroy()
    })
    request.once('error', (error) => {
      if (!settled) {
        settled = true
        reject(asFetchError(error, options.signal))
      }
    })
    if (options.signal.aborted) abort()
    else request.end()
  })
}

function asFetchError(error: Error, signal: AbortSignal): LinkFetchError {
  return signal.aborted
    ? new LinkFetchError(LinkCopyReason.timeout)
    : error instanceof LinkFetchError
      ? error
      : new LinkFetchError(LinkCopyReason.unreachable, error.message)
}
