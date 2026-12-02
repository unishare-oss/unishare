import { describe, expect, it } from 'vitest'
import { courseHref, flashcardBack, pickedOption } from './surface-actions'

describe('surface actions', () => {
  it('reads a flashcard back or an option by index, and nothing else', () => {
    expect(flashcardBack(['LIFO', 'FIFO'], 1)).toBe('FIFO')
    expect(pickedOption(['A', 'B'], 0)).toBe('A')
    for (const index of [-1, 2, 0.5, 'x', undefined]) {
      expect(pickedOption(['A', 'B'], index)).toBeNull()
    }
    expect(flashcardBack(null, 0)).toBeNull()
    expect(flashcardBack([{ text: 'x' }], 0)).toBeNull()
    expect(pickedOption(['   '], 0)).toBeNull()
  })

  it('builds a course link from a course id only', () => {
    expect(courseHref('cms60od3w0002bdg6no31vnk5')).toBe('/courses/cms60od3w0002bdg6no31vnk5')
    for (const id of ['../admin', 'https://evil.example', 'a b', '', 42, null]) {
      expect(courseHref(id)).toBeNull()
    }
  })
})
