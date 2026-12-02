import { validatePayload } from '@a2ui/agent'
import { basicCatalog } from '@a2ui/web_core/catalogs/basic/v1'
import {
  buildChoice,
  buildCourseList,
  buildExamList,
  buildFlashcards,
  LIST_ROWS_MAX,
} from './builders'
import type { A2uiMessage } from './surface.types'

const valid = (messages: A2uiMessage[]) =>
  expect(() => validatePayload([basicCatalog], messages)).not.toThrow()

const componentsOf = (messages: A2uiMessage[]) =>
  (messages[1] as { updateComponents: { components: Record<string, unknown>[] } }).updateComponents
    .components

/** Every component type a surface uses: none may load or open anything. */
const typesOf = (messages: A2uiMessage[]) => new Set(componentsOf(messages).map((c) => c.component))

const LOADS_OR_OPENS = ['Image', 'Video', 'AudioPlayer']

describe('surface builders', () => {
  describe('buildFlashcards', () => {
    const cards = [
      { front: 'What is a stack?', back: 'Last in, first out' },
      { front: 'What is a queue?', back: 'First in, first out' },
    ]

    it('produces messages the basic catalog accepts', () => {
      valid(buildFlashcards('Data structures', cards).messages)
      valid(buildFlashcards('One', [cards[0]]).messages)
    })

    it('keeps the backs out of the messages until the page reveals one', () => {
      const surface = buildFlashcards('Data structures', cards)
      expect(surface.answers).toEqual(['Last in, first out', 'First in, first out'])
      expect(JSON.stringify(surface.messages)).not.toContain('Last in')
      expect(JSON.stringify(surface.messages)).toContain('What is a stack?')
    })

    it('gives each card a reveal button that names its index', () => {
      const buttons = componentsOf(buildFlashcards('t', cards).messages).filter(
        (c) => c.component === 'Button',
      )
      expect(buttons.map((b) => b.action)).toEqual([
        { event: { name: 'reveal', context: { index: 0 } } },
        { event: { name: 'reveal', context: { index: 1 } } },
      ])
    })
  })

  describe('buildChoice', () => {
    it('draws one button per option and lists the options for the page', () => {
      const surface = buildChoice('Which course?', ['CSC102', 'CSC209'])
      valid(surface.messages)
      expect(surface.answers).toEqual(['CSC102', 'CSC209'])
      const picks = componentsOf(surface.messages)
        .filter((c) => c.component === 'Button')
        .map((b) => b.action)
      expect(picks).toEqual([
        { event: { name: 'pick', context: { index: 0 } } },
        { event: { name: 'pick', context: { index: 1 } } },
      ])
    })
  })

  describe('buildExamList', () => {
    const exam = {
      course: 'CSC102 Programming',
      title: 'Final',
      startsAt: '2026-12-10T02:00:00.000Z',
      room: 'B201',
    }

    it('produces messages the basic catalog accepts, with and without a room', () => {
      valid(buildExamList([exam, { ...exam, room: undefined }]).messages)
      valid(buildExamList([]).messages)
    })

    it('leaves the date to the browser, so it shows in the student’s time zone', () => {
      const when = componentsOf(buildExamList([exam]).messages).find((c) => c.id === 'exam_when_0')
      expect(when?.text).toEqual({
        '@call': 'formatDate',
        args: { value: '2026-12-10T02:00:00.000Z', format: 'EEE d MMM, HH:mm' },
      })
    })

    it(`draws at most ${LIST_ROWS_MAX} exams`, () => {
      const many = Array.from({ length: LIST_ROWS_MAX + 3 }, () => exam)
      const cards = componentsOf(buildExamList(many).messages).filter((c) => c.component === 'Card')
      expect(cards).toHaveLength(LIST_ROWS_MAX)
    })
  })

  describe('buildCourseList', () => {
    it('produces messages the basic catalog accepts, Open carrying only the course id', () => {
      const surface = buildCourseList([{ id: 'c1', code: 'CSC102', name: 'Programming' }])
      valid(surface.messages)
      const open = componentsOf(surface.messages).find((c) => c.component === 'Button')
      expect(open?.action).toEqual({ event: { name: 'open', context: { courseId: 'c1' } } })
    })
  })

  it('never uses a component that loads or opens something', () => {
    const all = [
      buildFlashcards('t', [{ front: 'f', back: 'b' }]),
      buildChoice('q', ['a', 'b']),
      buildExamList([{ course: 'c', title: 't', startsAt: '2026-01-01T00:00:00Z' }]),
      buildCourseList([{ id: 'c1', code: 'C', name: 'n' }]),
    ]
    for (const surface of all) {
      for (const type of LOADS_OR_OPENS) expect(typesOf(surface.messages).has(type)).toBe(false)
      expect(JSON.stringify(surface.messages)).not.toContain('openUrl')
    }
  })
})
