import { act, render, screen } from '@testing-library/react'
import { useForm, type UseFormReturn } from 'react-hook-form'
import { describe, expect, it, vi } from 'vitest'
import { POST_LIMITS } from '@unishare/config'
import type { CreatePostFormValues } from '@/lib/posts/form-types'
import { DESCRIPTION_TOO_LONG, DetailsStep, TITLE_TOO_LONG } from './details-step'

vi.mock('@/components/TagInput', () => ({ TagInput: () => <div /> }))

let form!: UseFormReturn<CreatePostFormValues>

function Harness({ title = '', description = '' }: { title?: string; description?: string }) {
  form = useForm<CreatePostFormValues>({
    defaultValues: {
      postType: 'NOTE',
      selectedDept: '',
      selectedCourse: '',
      title,
      description,
      isAnonymous: false,
      year: '',
      semester: '',
      moduleNum: '',
      examYear: '',
      externalUrl: '',
      files: [],
      tags: [],
    },
  })
  return <DetailsStep form={form} postType="NOTE" />
}

/** What the edit page does on Save when its schema fails: runs the field rules. */
async function check(field: 'title' | 'description') {
  let valid = true
  await act(async () => {
    valid = await form.trigger(field)
  })
  return valid
}

describe('DetailsStep', () => {
  it('uses the module dropdown', () => {
    render(<Harness />)
    expect(screen.getByRole('combobox', { name: /module/i })).toBeInTheDocument()
    expect(screen.queryByRole('spinbutton', { name: /module/i })).not.toBeInTheDocument()
  })

  it('says so when the title is longer than the API accepts', async () => {
    render(<Harness title={'t'.repeat(POST_LIMITS.titleMax + 1)} />)

    expect(await check('title')).toBe(false)
    expect(screen.getByText(TITLE_TOO_LONG)).toBeInTheDocument()
  })

  it('says so when the description is longer than the API accepts', async () => {
    render(<Harness title="Week 1" description={'d'.repeat(POST_LIMITS.descriptionMax + 1)} />)

    expect(await check('description')).toBe(false)
    expect(screen.getByText(DESCRIPTION_TOO_LONG)).toBeInTheDocument()
  })

  it('accepts a title at the limit counted as the API counts it, emoji included', async () => {
    // 200 characters to the API, 201 UTF-16 units.
    render(<Harness title={'t'.repeat(POST_LIMITS.titleMax - 1) + '😀'} />)

    expect(await check('title')).toBe(true)
  })
})
