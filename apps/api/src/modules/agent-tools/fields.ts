import { z } from 'zod'

/**
 * Text counted in characters (code points), as class-validator and the web's `charCount` count
 * it, so an emoji is one character here too. zod's own `.max` counts UTF-16 units, which would
 * refuse an emoji-heavy comment the web allowed. `maxLength` still reaches Gemini's schema.
 */
export function chars(max: number, { min = 0 }: { min?: number } = {}) {
  return z
    .string()
    .trim()
    .refine((s) => [...s].length >= min, {
      message: min === 1 ? 'Required' : `At least ${min} characters`,
    })
    .refine((s) => [...s].length <= max, { message: `At most ${max} characters` })
    .meta({ maxLength: max, ...(min > 0 && { minLength: min }) })
}
