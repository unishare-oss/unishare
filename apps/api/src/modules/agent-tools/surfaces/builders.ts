import { BASIC_CATALOG_ID, type A2uiMessage, type Surface } from './surface.types'

/**
 * The surfaces Noto draws, built from data that has already been checked. The model never writes
 * A2UI: it supplies words, and these functions decide every component. All words go into `Text`,
 * which the web renders as plain text, and nothing here uses Image, Video, AudioPlayer or
 * `openUrl`, so a surface can't load or open anything.
 */

export const FLASHCARDS_MAX = 12
export const FLASHCARD_FRONT_MAX = 200
export const FLASHCARD_BACK_MAX = 500
export const CHOICE_OPTIONS_MIN = 2
export const CHOICE_OPTIONS_MAX = 6
export const CHOICE_QUESTION_MAX = 200
export const CHOICE_OPTION_MAX = 80
/** Rows a list surface draws; Gemini still reads every row. */
export const LIST_ROWS_MAX = 10

type Component = Record<string, unknown>

/** One surface: create it, give it its components, then its starting data. */
function surface(surfaceId: string, components: Component[], data?: unknown): A2uiMessage[] {
  return [
    { version: '1.0', createSurface: { surfaceId, catalogId: BASIC_CATALOG_ID } },
    { version: '1.0', updateComponents: { surfaceId, components } },
    ...(data === undefined
      ? []
      : [{ version: '1.0', updateDataModel: { surfaceId, path: '/', value: data } }]),
  ]
}

const text = (id: string, value: unknown, variant?: 'caption' | 'body'): Component => ({
  id,
  component: 'Text',
  text: value,
  ...(variant && { variant }),
})

const button = (
  id: string,
  label: string,
  name: string,
  context: Record<string, unknown>,
  variant: 'default' | 'primary' | 'borderless' = 'default',
): Component[] => [
  { id, component: 'Button', child: `${id}_label`, variant, action: { event: { name, context } } },
  text(`${id}_label`, label),
]

export interface Flashcard {
  front: string
  back: string
}

/**
 * Cards with the question showing and a Show answer button. The backs are not in the messages:
 * they travel as `answers`, and the page writes one into the card when its button is pressed.
 */
export function buildFlashcards(title: string, cards: Flashcard[]): Surface {
  const components: Component[] = [
    { id: 'root', component: 'Column', children: ['title', ...cards.map((_, i) => `card_${i}`)] },
    text('title', title, 'caption'),
  ]
  cards.forEach((card, i) => {
    components.push(
      { id: `card_${i}`, component: 'Card', child: `body_${i}` },
      {
        id: `body_${i}`,
        component: 'Column',
        children: [`front_${i}`, `back_${i}`, `reveal_${i}`],
      },
      text(`front_${i}`, card.front),
      text(`back_${i}`, { '@path': `/c/${i}/back` }),
      ...button(`reveal_${i}`, 'Show answer', 'reveal', { index: i }),
    )
  })
  return {
    kind: 'flashcards',
    messages: surface('flashcards', components, { c: cards.map(() => ({ back: '' })) }),
    answers: cards.map((card) => card.back),
  }
}

/**
 * A question with one button per option. The page sends the picked option's words as the
 * student's next message, so `answers` lists them in order.
 */
export function buildChoice(question: string, options: string[]): Surface {
  const components: Component[] = [
    {
      id: 'root',
      component: 'Column',
      children: ['question', ...options.map((_, i) => `option_${i}`)],
    },
    text('question', question),
    ...options.flatMap((option, i) => button(`option_${i}`, option, 'pick', { index: i })),
  ]
  return { kind: 'choice', messages: surface('choice', components), answers: options }
}

export interface ExamRow {
  course: string
  title: string
  /**
   * ISO time. A2UI's formatDate prints in UTC, so the web swaps each call for the same pattern
   * formatted in the student's own time zone (apps/web/lib/assistant/localize-dates.ts). The
   * pattern uses `E`: A2UI repeats the weekday for `EEE`.
   */
  startsAt: string
  room?: string
}

/** Upcoming exams, one card each, soonest first as given. */
export function buildExamList(exams: ExamRow[]): Surface {
  const rows = exams.slice(0, LIST_ROWS_MAX)
  const components: Component[] = [
    {
      id: 'root',
      component: 'Column',
      children: ['title', ...rows.map((_, i) => `exam_${i}`)],
    },
    text('title', 'Upcoming exams', 'caption'),
  ]
  rows.forEach((exam, i) => {
    components.push(
      { id: `exam_${i}`, component: 'Card', child: `exam_body_${i}` },
      {
        id: `exam_body_${i}`,
        component: 'Column',
        children: [`exam_name_${i}`, `exam_when_${i}`, ...(exam.room ? [`exam_room_${i}`] : [])],
      },
      text(`exam_name_${i}`, [exam.course, exam.title].filter(Boolean).join(' · ')),
      text(
        `exam_when_${i}`,
        { '@call': 'formatDate', args: { value: exam.startsAt, format: 'E d MMM, HH:mm' } },
        'caption',
      ),
      ...(exam.room ? [text(`exam_room_${i}`, `Room ${exam.room}`, 'caption')] : []),
    )
  })
  return { kind: 'exams', messages: surface('exams', components) }
}

export interface CourseRow {
  id: string
  code: string
  name: string
}

/**
 * The student's courses, each with Open. The button carries the course id only: the page builds
 * the link itself, so a surface can never send the student to an address it chose.
 */
export function buildCourseList(courses: CourseRow[]): Surface {
  const rows = courses.slice(0, LIST_ROWS_MAX)
  const components: Component[] = [
    {
      id: 'root',
      component: 'Column',
      children: ['title', ...rows.map((_, i) => `course_${i}`)],
    },
    text('title', 'Your courses', 'caption'),
  ]
  rows.forEach((course, i) => {
    components.push(
      { id: `course_${i}`, component: 'Card', child: `course_row_${i}` },
      {
        id: `course_row_${i}`,
        component: 'Row',
        justify: 'spaceBetween',
        align: 'center',
        children: [`course_name_${i}`, `course_open_${i}`],
      },
      text(`course_name_${i}`, `${course.code} · ${course.name}`),
      ...button(`course_open_${i}`, 'Open', 'open', { courseId: course.id }, 'borderless'),
    )
  })
  return { kind: 'courses', messages: surface('courses', components) }
}
