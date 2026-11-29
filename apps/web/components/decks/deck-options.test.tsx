import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import { Form } from '@/components/ui/form'
import { DECK_FORM_DEFAULTS, type DeckFormValues } from './deck-form-schema'

const mocks = vi.hoisted(() => ({ deckWebSearch: true }))
vi.mock('@/hooks/use-features', () => ({
  useFeatures: () => ({ deckWebSearch: mocks.deckWebSearch }),
}))

const { DeckOptions } = await import('./deck-options')

function Harness() {
  const form = useForm<DeckFormValues>({ defaultValues: DECK_FORM_DEFAULTS })
  return (
    <Form {...form}>
      <DeckOptions />
    </Form>
  )
}

async function openMoreOptions() {
  render(<Harness />)
  await userEvent.click(screen.getByRole('button', { name: /more options/i }))
}

describe('DeckOptions', () => {
  it('offers web search while it is on', async () => {
    mocks.deckWebSearch = true
    await openMoreOptions()

    expect(screen.getByText('Search the web')).toBeInTheDocument()
  })

  it('leaves the web search option out when it is off', async () => {
    mocks.deckWebSearch = false
    await openMoreOptions()

    expect(screen.queryByText('Search the web')).not.toBeInTheDocument()
    expect(screen.getByText('Title slide')).toBeInTheDocument()
  })
})
