/**
 * Flashcards written from a post's AI summary, for Noto to draw (see `show_flashcards`).
 *
 * Built like the practice quiz: the model writes the words, this file checks them, and the server
 * draws the cards (agent-tools/surfaces/builders.ts), so a document cannot steer what is drawn.
 */

export const FLASHCARD_LIMITS = {
  /** Cards in one set. */
  min: 1,
  max: 12,
  default: 6,
  /** In characters (code points), as the API's validators count them. */
  titleMax: 80,
  frontMax: 200,
  backMax: 500,
} as const

export interface Flashcard {
  front: string
  back: string
}

/** The characters in a string, counting an emoji once, as class-validator does. */
const length = (text: string) => Array.from(text).length

export function buildFlashcardPrompt(count: number): string {
  return `You write flashcards for university students.

Based on the study material below, write exactly ${count} flashcards in JSON format.

IMPORTANT RULES:
- Each card has a "front" and a "back"
- The front is one short question or term, at most ${FLASHCARD_LIMITS.frontMax} characters
- The back is the answer, clear and brief, at most ${FLASHCARD_LIMITS.backMax} characters
- Use only what the material says; do not add facts from elsewhere
- Cover different parts of the material, and do not repeat a card
- If the material describes an activity (a presentation, an exam, a deadline) rather than teachable
  subject matter, write cards about the details it does give, such as what is covered, when and what
  is required, and nothing it does not say
- Never use a literal double-quote character inside a front or back; use single quotes ('...') if
  you need to quote a term, so the JSON stays valid
- Output ONLY valid JSON, nothing else

Study Material:
{TEXT}

Output format:
[
  { "front": "Question or term?", "back": "The answer." }
]`
}

/**
 * The cards in a model's reply, or an error saying what was wrong with them. Throws rather than
 * trimming: cutting a back in the middle of a sentence is worse than asking the model again. A reply
 * with fewer than half the cards asked for counts as a failed one, so the caller asks again, but a
 * set a card or two short is still worth showing.
 */
export function parseFlashcards(reply: string, count: number): Flashcard[] {
  const match = reply.match(/\[[\s\S]*\]/)
  if (!match) throw new Error('Invalid response format from AI')

  const raw: unknown = JSON.parse(match[0])
  if (!Array.isArray(raw) || raw.length === 0) throw new Error('The model returned no flashcards')

  const cards = raw.slice(0, count).map((item: unknown, i): Flashcard => {
    const { front, back } = (item ?? {}) as { front?: unknown; back?: unknown }
    if (typeof front !== 'string' || !front.trim()) throw new Error(`Card ${i + 1} has no front`)
    if (typeof back !== 'string' || !back.trim()) throw new Error(`Card ${i + 1} has no back`)
    if (length(front.trim()) > FLASHCARD_LIMITS.frontMax) {
      throw new Error(`Card ${i + 1} has a front over ${FLASHCARD_LIMITS.frontMax} characters`)
    }
    if (length(back.trim()) > FLASHCARD_LIMITS.backMax) {
      throw new Error(`Card ${i + 1} has a back over ${FLASHCARD_LIMITS.backMax} characters`)
    }
    return { front: front.trim(), back: back.trim() }
  })
  if (cards.length < Math.ceil(count / 2)) {
    throw new Error(`The model returned ${cards.length} of ${count} flashcards`)
  }
  return cards
}
