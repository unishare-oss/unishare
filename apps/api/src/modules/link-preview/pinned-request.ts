import * as http from 'http'
import * as https from 'https'
import type { LookupFunction } from 'net'
import * as zlib from 'zlib'

export interface PinnedTarget {
  address: string
  family: 4 | 6
}

export interface FetchedPage {
  status: number
  headers: Record<string, string>
  body: string
}

export interface FetchOptions {
  timeoutMs: number
  maxBytes: number
  headers: Record<string, string>
}

const MAX_HEADER_BYTES = 64 * 1024

/**
 * One GET request, sent to an address that has already been checked, never to a fresh DNS answer.
 *
 * The URL keeps its hostname, so the Host header and TLS certificate check are for the real site,
 * but the connection goes to `target`. That closes DNS rebinding: the name cannot resolve to a
 * public address for the check and a private one for the fetch.
 *
 * Redirects are not followed here; the caller decides on each one. The body is read up to
 * `maxBytes` and the rest dropped, since a page's metadata sits near the top, and the whole request
 * gives up after `timeoutMs`.
 */
export function fetchPinned(
  url: URL,
  target: PinnedTarget,
  options: FetchOptions,
): Promise<FetchedPage> {
  const client = url.protocol === 'https:' ? https : http
  // Node may ask for every address at once (`all`) when it races IPv4 and IPv6; either way it only
  // ever gets the one that was checked.
  const lookup: LookupFunction = (_hostname, lookupOptions, callback) => {
    if (lookupOptions.all) {
      callback(null, [{ address: target.address, family: target.family }])
    } else {
      callback(null, target.address, target.family)
    }
  }

  return new Promise((resolve, reject) => {
    let settled = false
    // One way out for every failure: the request, the response and any decoder are all destroyed,
    // so a broken or stalled body cannot keep a connection open after the preview has given up.
    let teardown: () => void = () => request.destroy()
    const fail = (err: Error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      teardown()
      reject(err)
    }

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
      (response) => {
        const headers: Record<string, string> = {}
        for (const [key, value] of Object.entries(response.headers)) {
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
        const stream: NodeJS.ReadableStream = decoder ? response.pipe(decoder) : response
        teardown = () => {
          decoder?.destroy()
          response.destroy()
          request.destroy()
        }
        // A response that breaks off mid-body reports it here, not on the decoder, so both listen.
        response.on('error', fail)
        response.on('aborted', () => fail(new Error('response aborted')))

        const chunks: Buffer[] = []
        let size = 0
        const finish = () => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          resolve({
            status: response.statusCode ?? 0,
            headers,
            body: Buffer.concat(chunks).toString('utf8'),
          })
        }

        stream.on('data', (chunk: Buffer) => {
          const room = options.maxBytes - size
          if (room <= 0) return
          chunks.push(chunk.length > room ? chunk.subarray(0, room) : chunk)
          size += Math.min(chunk.length, room)
          if (size >= options.maxBytes) {
            finish()
            teardown()
          }
        })
        stream.on('end', finish)
        stream.on('error', fail)
      },
    )

    // Settles the promise itself rather than relying on the socket, which may already be closed.
    const timer = setTimeout(() => fail(new Error('timed out')), options.timeoutMs)

    request.on('error', fail)
    request.end()
  })
}
