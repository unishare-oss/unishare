import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { format } from 'date-fns'
import { AssistantSurface } from '@/components/assistant/assistant-surface'
import type { AssistantSurfaceView } from '@/hooks/use-assistant'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

const CATALOG = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json'

/** The three messages every builder in agent-tools/surfaces/builders.ts produces. */
function messages(surfaceId: string, components: Record<string, unknown>[], data?: unknown) {
  return [
    { version: '1.0', createSurface: { surfaceId, catalogId: CATALOG } },
    { version: '1.0', updateComponents: { surfaceId, components } },
    ...(data === undefined
      ? []
      : [{ version: '1.0', updateDataModel: { surfaceId, path: '/', value: data } }]),
  ]
}

const button = (id: string, label: string, name: string, context: Record<string, unknown>) => [
  { id, component: 'Button', child: `${id}_label`, action: { event: { name, context } } },
  { id: `${id}_label`, component: 'Text', text: label },
]

const flashcards: AssistantSurfaceView = {
  id: 's1',
  kind: 'flashcards',
  messages: messages(
    'flashcards',
    [
      { id: 'root', component: 'Column', children: ['title', 'card_0'] },
      { id: 'title', component: 'Text', text: 'Stacks', variant: 'caption' },
      { id: 'card_0', component: 'Card', child: 'body_0' },
      { id: 'body_0', component: 'Column', children: ['front_0', 'back_0', 'reveal_0'] },
      { id: 'front_0', component: 'Text', text: 'What is a stack?' },
      { id: 'back_0', component: 'Text', text: { '@path': '/c/0/back' } },
      ...button('reveal_0', 'Show answer', 'reveal', { index: 0 }),
    ],
    { c: [{ back: '' }] },
  ),
  answers: ['Last in, first out'],
}

const choice: AssistantSurfaceView = {
  id: 's2',
  kind: 'choice',
  messages: messages('choice', [
    { id: 'root', component: 'Column', children: ['question', 'option_0', 'option_1'] },
    { id: 'question', component: 'Text', text: 'Which course?' },
    ...button('option_0', 'CSC102', 'pick', { index: 0 }),
    ...button('option_1', 'CSC209', 'pick', { index: 1 }),
  ]),
  answers: ['CSC102', 'CSC209'],
}

const courses = (courseId: string): AssistantSurfaceView => ({
  id: 's3',
  kind: 'courses',
  messages: messages('courses', [
    { id: 'root', component: 'Column', children: ['course_0'] },
    { id: 'course_0', component: 'Card', child: 'row_0' },
    { id: 'row_0', component: 'Row', children: ['name_0', 'open_0'] },
    { id: 'name_0', component: 'Text', text: 'CSC102 · Programming' },
    ...button('open_0', 'Open', 'open', { courseId }),
  ]),
})

const exams: AssistantSurfaceView = {
  id: 's4',
  kind: 'exams',
  messages: messages('exams', [
    { id: 'root', component: 'Column', children: ['exam_name_0', 'exam_when_0'] },
    { id: 'exam_name_0', component: 'Text', text: 'CSC102 · Final' },
    {
      id: 'exam_when_0',
      component: 'Text',
      text: {
        '@call': 'formatDate',
        args: { value: '2026-12-10T02:00:00.000Z', format: 'E d MMM, HH:mm' },
      },
    },
  ]),
}

describe('AssistantSurface', () => {
  beforeEach(() => push.mockClear())

  it('shows a flashcard’s back only once Show answer is pressed', async () => {
    render(<AssistantSurface surface={flashcards} />)
    expect(await screen.findByText('What is a stack?')).toBeTruthy()
    expect(screen.queryByText('Last in, first out')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }))

    expect(await screen.findByText('Last in, first out')).toBeTruthy()
  })

  it('sends the picked option as the student’s next message', async () => {
    const onPick = vi.fn()
    render(<AssistantSurface surface={choice} onPick={onPick} />)

    fireEvent.click(await screen.findByRole('button', { name: 'CSC209' }))

    // A2UI raises actions after the click returns.
    await waitFor(() => expect(onPick).toHaveBeenCalledWith('CSC209'))
  })

  it('turns the buttons off for a choice that can no longer be answered', async () => {
    render(<AssistantSurface surface={choice} />)

    const buttons = await screen.findAllByRole('button')
    expect(buttons).toHaveLength(2)
    // Off, not buttons that look pressable and do nothing.
    for (const button of buttons) expect(button.matches(':disabled')).toBe(true)
    expect(screen.getByText('Which course?')).toBeTruthy()
  })

  it('keeps the buttons on while a choice can be answered', async () => {
    render(<AssistantSurface surface={choice} onPick={vi.fn()} />)
    for (const button of await screen.findAllByRole('button')) {
      expect(button.matches(':disabled')).toBe(false)
    }
  })

  it('does not turn off a flashcard, which needs no one to pick', async () => {
    render(<AssistantSurface surface={flashcards} />)
    const reveal = await screen.findByRole('button', { name: 'Show answer' })
    expect(reveal.matches(':disabled')).toBe(false)
  })

  it('opens the course page from its id, and lets the drawer step aside', async () => {
    const onNavigate = vi.fn()
    render(
      <AssistantSurface surface={courses('cms60od3w0002bdg6no31vnk5')} onNavigate={onNavigate} />,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Open' }))

    await waitFor(() => expect(push).toHaveBeenCalledWith('/courses/cms60od3w0002bdg6no31vnk5'))
    expect(onNavigate).toHaveBeenCalled()
  })

  it('opens nothing for an id that is not a course id', async () => {
    render(<AssistantSurface surface={courses('../../admin')} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }))
    expect(push).not.toHaveBeenCalled()
  })

  it('writes an exam’s time in the browser’s own time zone, not UTC', async () => {
    render(<AssistantSurface surface={exams} />)
    expect(await screen.findByText('CSC102 · Final')).toBeTruthy()
    // The same pattern the calendar uses: whatever zone this machine is in.
    const expected = format(new Date('2026-12-10T02:00:00.000Z'), 'E d MMM, HH:mm')
    await waitFor(() => expect(screen.getByText(expected)).toBeTruthy())
  })
})
