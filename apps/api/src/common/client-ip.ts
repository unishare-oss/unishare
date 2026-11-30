/**
 * The visitor's IP address, as Cloudflare saw it, or null for a request that did not come
 * through Cloudflare.
 *
 * Every public request reaches the API through the Cloudflare tunnel and then the web app's
 * `/api` proxy, so `req.ip` is the web pod and the first `X-Forwarded-For` entry is an internal
 * hop. Cloudflare sets `CF-Connecting-IP` itself and overwrites any value a client sends, so it is
 * the one header that names the visitor. Only something already inside the cluster can send it
 * unchecked, which is why a request without it is treated as internal, not as a visitor.
 */
export function clientIp(
  headers: Headers | Record<string, string | string[] | undefined> | undefined,
): string | null {
  if (!headers) return null
  const raw =
    typeof (headers as Headers).get === 'function'
      ? (headers as Headers).get('cf-connecting-ip')
      : (headers as Record<string, string | string[] | undefined>)['cf-connecting-ip']
  const value = Array.isArray(raw) ? raw[0] : raw
  return value?.trim() || null
}
