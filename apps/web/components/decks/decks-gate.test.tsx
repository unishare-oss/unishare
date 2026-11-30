import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const mocks = vi.hoisted(() => ({ decks: true }))
vi.mock('@/hooks/use-features', () => ({ useFeatures: () => ({ decks: mocks.decks }) }))

const { DecksGate } = await import('./decks-gate')

describe('DecksGate', () => {
  it('shows the deck page while decks are on', () => {
    mocks.decks = true
    render(<DecksGate>Deck list</DecksGate>)

    expect(screen.getByText('Deck list')).toBeInTheDocument()
  })

  it('says decks are off instead of the page', () => {
    mocks.decks = false
    render(<DecksGate>Deck list</DecksGate>)

    expect(screen.queryByText('Deck list')).not.toBeInTheDocument()
    expect(screen.getByText('Decks are turned off')).toBeInTheDocument()
  })
})
