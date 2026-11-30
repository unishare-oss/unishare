/**
 * Text length as the API counts it.
 *
 * class-validator's MaxLength counts Unicode code points, so an emoji is one character to the
 * server but two to a browser's `maxLength`, which counts UTF-16 code units. A field capped
 * with `maxLength` would therefore refuse text the API accepts. These count and cut the way the
 * API does.
 */

/** Characters, as the API's MaxLength and MinLength count them. */
export function charCount(text: string): number {
  return Array.from(text).length
}

/** The text cut to `max` characters, never inside an emoji. Unchanged when it already fits. */
export function clampChars(text: string, max: number): string {
  if (text.length <= max) return text
  let out = ''
  let count = 0
  for (const char of text) {
    if (count === max) break
    out += char
    count++
  }
  return out
}
