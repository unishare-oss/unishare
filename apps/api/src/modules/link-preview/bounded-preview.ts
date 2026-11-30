/**
 * A preview cut to what a card shows. The page decides every field, so without this one page
 * with a 900 KB description or 2,000 images became a 1 MB response, cached for a day, and a
 * few minutes of such links could fill Redis.
 */
export const PREVIEW_LIMITS = {
  title: 300,
  description: 500,
  siteName: 100,
  url: 2048,
  imageUrl: 1024,
  images: 3,
  favicons: 2,
} as const

/** Above this, even after cutting, the preview is returned but not cached. */
export const MAX_CACHED_PREVIEW_BYTES = 16 * 1024

const cut = (value: unknown, max: number): string | undefined =>
  typeof value === 'string' ? value.slice(0, max) : undefined

const urls = (value: unknown, count: number): string[] =>
  Array.isArray(value)
    ? value
        .filter((v): v is string => typeof v === 'string' && v.length <= PREVIEW_LIMITS.imageUrl)
        .slice(0, count)
    : []

export function boundPreview<T extends object>(preview: T): T {
  const p = preview as Record<string, unknown>
  const bounded: Record<string, unknown> = { ...p }
  for (const key of ['title', 'description', 'siteName', 'url'] as const) {
    if (key in p) bounded[key] = cut(p[key], PREVIEW_LIMITS[key])
  }
  if ('images' in p) bounded.images = urls(p.images, PREVIEW_LIMITS.images)
  if ('favicons' in p) bounded.favicons = urls(p.favicons, PREVIEW_LIMITS.favicons)
  // Videos are never shown on a card.
  if ('videos' in p) bounded.videos = []
  return bounded as T
}
