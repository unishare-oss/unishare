/**
 * What the drawer does when a student presses something in a surface Noto drew. A surface's
 * action only names an index or an id; everything it leads to (the text to show, the message to
 * send, the page to open) is read from data the server sent beside it, and checked here, never
 * taken as a URL or markup.
 */

/** The answer text at `index` of a list of strings, or null. */
function stringAt(list: unknown, index: unknown): string | null {
  const i = Number(index)
  if (!Array.isArray(list) || !Number.isInteger(i) || i < 0 || i >= list.length) return null
  const value: unknown = list[i]
  return typeof value === 'string' && value.trim() ? value : null
}

/** The back of flashcard `index`, to write into the card when Show answer is pressed. */
export function flashcardBack(answers: unknown, index: unknown): string | null {
  return stringAt(answers, index)
}

/** The words of option `index`, sent as the student's next message. */
export function pickedOption(options: unknown, index: unknown): string | null {
  return stringAt(options, index)
}

/** Course ids are cuids; anything else is not a course page. */
const COURSE_ID = /^[a-z0-9]{8,40}$/i

/** The course page for Open, built here from the id so a surface can't choose the address. */
export function courseHref(courseId: unknown): string | null {
  return typeof courseId === 'string' && COURSE_ID.test(courseId) ? `/courses/${courseId}` : null
}
