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

/** What the confirm card offers to edit in one field of a write tool. */
export interface EditableField {
  key: string
  label: string
  maxLength: number
  /** Required fields can't be emptied on the card. */
  required: boolean
  multiline: boolean
}

interface EditableMeta {
  editable?: string
  maxLength?: number
  multiline?: boolean
}

/**
 * Marks a write tool's field as one the student may change on the confirm card. The card is drawn
 * from these marks, so a new write tool gets an editable card by marking its fields.
 */
export function editable<T extends z.ZodType>(
  schema: T,
  label: string,
  { multiline = false }: { multiline?: boolean } = {},
): T {
  return schema.meta({ ...(schema.meta() ?? {}), editable: label, multiline }) as T
}

/** The marked fields of a write tool's input, in the order the schema lists them. */
export function editableFields(input: z.ZodType): EditableField[] {
  if (!(input instanceof z.ZodObject)) return []
  return Object.entries(input.shape as Record<string, z.ZodType>).flatMap(([key, field]) => {
    const optional = field instanceof z.ZodOptional
    const inner = optional ? (field.unwrap() as z.ZodType) : field
    const meta = { ...(inner.meta() ?? {}), ...(field.meta() ?? {}) } as EditableMeta
    if (!meta.editable || !meta.maxLength) return []
    return [
      {
        key,
        label: meta.editable,
        maxLength: meta.maxLength,
        required: !optional,
        multiline: Boolean(meta.multiline),
      },
    ]
  })
}

/** Gemini's copy of a JSON schema, without the marks only Unishare reads. */
export function withoutUnishareMarks(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(withoutUnishareMarks)
  if (!schema || typeof schema !== 'object') return schema
  return Object.fromEntries(
    Object.entries(schema as Record<string, unknown>)
      .filter(([key]) => key !== 'editable' && key !== 'multiline')
      .map(([key, value]) => [key, withoutUnishareMarks(value)]),
  )
}
