/** One A2UI v1.0 message: `createSurface`, `updateComponents` or `updateDataModel`. */
export type A2uiMessage = Record<string, unknown>

/** A2UI's basic catalog, protocol v1.0: the only catalog Noto's surfaces use. */
export const BASIC_CATALOG_ID = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json'

export const SURFACE_KINDS = ['practice_quiz', 'flashcards', 'choice', 'exams', 'courses'] as const
export type SurfaceKind = (typeof SURFACE_KINDS)[number]

/**
 * Something drawn in a reply for the student to use. Built by the server from checked data: the
 * model supplies words, never layout. `answers` travels beside the messages and holds what the
 * student checks or reveals, so the surface itself only carries what they may see now.
 */
export interface Surface {
  kind: SurfaceKind
  messages: A2uiMessage[]
  answers?: unknown
}
