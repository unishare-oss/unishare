import { EXAM_LIMITS } from '@unishare/config'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const engineering = { id: 'f-eng', name: 'Faculty of Engineering', universityId: 'u-kmutt' }

vi.mock('@/hooks/use-my-departments', () => ({
  useMyDepartments: () => ({
    departments: [
      { id: 'd1', name: 'Computer Engineering', courseCount: 0, faculty: engineering },
      { id: 'd2', name: 'Civil Engineering', courseCount: 0, faculty: engineering },
    ],
    isLoading: false,
    noUniversity: false,
  }),
}))
vi.mock('@/src/lib/api/generated/courses/courses', () => ({
  useCoursesControllerFindAll: () => ({ data: { items: [] } }),
}))

const { AddExamModal, EMPTY_EXAM_FORM } = await import('./add-exam-modal')

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
})
afterEach(cleanup)

describe('AddExamModal department picker', () => {
  it("offers only the user's university departments", () => {
    render(
      <AddExamModal
        open
        value={EMPTY_EXAM_FORM}
        onChange={vi.fn()}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    )
    fireEvent.focus(screen.getByPlaceholderText('Select a department…'))

    expect(screen.getByText('Computer Engineering')).toBeInTheDocument()
    expect(screen.getByText('Civil Engineering')).toBeInTheDocument()
    expect(screen.queryByText('School of Information Technology')).not.toBeInTheDocument()
  })
})

describe('AddExamModal limits', () => {
  function typeInto(placeholder: string, text: string) {
    const onChange = vi.fn()
    render(
      <AddExamModal
        open
        value={EMPTY_EXAM_FORM}
        onChange={onChange}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    )
    fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value: text } })
    return onChange.mock.calls.at(-1)?.[0]
  }

  it('keeps a title the API accepts whole, emoji included', () => {
    // 100 characters to the API, 101 UTF-16 units: a plain maxLength would cut it.
    const title = 'a'.repeat(EXAM_LIMITS.titleMax - 1) + '😀'
    expect(typeInto('e.g. Midterm Exam', title).title).toBe(title)
  })

  it.each([
    ['title', 'e.g. Midterm Exam', EXAM_LIMITS.titleMax],
    ['examRoom', 'e.g. Room 204', EXAM_LIMITS.roomMax],
    ['notes', 'Anything students should know', EXAM_LIMITS.notesMax],
  ] as const)('stops %s at the API limit, never inside an emoji', (field, placeholder, max) => {
    const kept: string = typeInto(placeholder, '😀'.repeat(max + 5))[field]
    expect(Array.from(kept)).toHaveLength(max)
    expect(kept).toBe('😀'.repeat(max))
  })
})
