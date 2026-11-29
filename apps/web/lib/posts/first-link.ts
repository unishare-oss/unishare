// http or https up to the next space or angle bracket. A pair of parentheses inside the address,
// as in Wikipedia's Heap_(data_structure), is kept; an unmatched ")" ends it, which is what closes
// a Markdown link around the address.
const URL_IN_TEXT = /https?:\/\/(?:[^\s<>()[\]]|\([^\s<>()[\]]*\))+/i
// Punctuation that ends a sentence rather than the address, as in "see https://a.test/x."
const TRAILING_PUNCTUATION = /[.,;:!?'"]+$/

/** The first web link written in a post's description, for its preview card, or null. */
export function firstLink(text: string | null | undefined): string | null {
  const match = text?.match(URL_IN_TEXT)?.[0]
  if (!match) return null
  const url = match.replace(TRAILING_PUNCTUATION, '')
  try {
    return new URL(url).href
  } catch {
    return null
  }
}

/** The host a link points at, without "www.", for showing where it goes. */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/**
 * The description as one plain line for a card: markdown marks and links removed, whitespace
 * collapsed. A card clamps it to two lines; the full text is on the post.
 */
export function plainExcerpt(text: string | null | undefined): string {
  return (text ?? '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
