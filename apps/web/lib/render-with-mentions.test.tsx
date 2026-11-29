import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { renderWithMentions } from '@/lib/render-with-mentions'
import { mentionIdsIn } from '@/lib/mentions'

const jane = { id: 'u1', name: 'Jane Doe' }

describe('renderWithMentions', () => {
  it('links a mentioned @Name to that person while keeping its current styling', () => {
    render(<p>{renderWithMentions('hi @Jane Doe!', [jane])}</p>)
    const el = screen.getByRole('link', { name: '@Jane Doe' })
    expect(el).toHaveAttribute('href', '/users/u1')
    expect(el).toHaveClass('font-semibold', 'text-primary', 'hover:underline')
  })

  it('links each mentioned person to their own profile', () => {
    const bob = { id: 'u2', name: 'Bob' }
    render(<p>{renderWithMentions('@Jane Doe and @Bob', [jane, bob])}</p>)

    expect(screen.getByRole('link', { name: '@Jane Doe' })).toHaveAttribute('href', '/users/u1')
    expect(screen.getByRole('link', { name: '@Bob' })).toHaveAttribute('href', '/users/u2')
  })

  it('links duplicate display names to the first person with that name', () => {
    const janeAgain = { id: 'u2', name: 'Jane Doe' }
    render(<p>{renderWithMentions('@Jane Doe and @Jane Doe', [jane, janeAgain])}</p>)

    const links = screen.getAllByRole('link', { name: '@Jane Doe' })
    expect(links).toHaveLength(2)
    links.forEach((link) => expect(link).toHaveAttribute('href', '/users/u1'))
  })

  it('leaves an email address and an unlisted @name plain', () => {
    render(<p>{renderWithMentions('mail email@Jane Doe and @Bob', [jane])}</p>)
    expect(document.querySelector('.font-semibold')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('still turns a URL into a link', () => {
    render(<p>{renderWithMentions('@Jane Doe see https://example.com', [jane], 'text-primary')}</p>)
    expect(screen.getByRole('link', { name: 'https://example.com' })).toHaveAttribute(
      'href',
      'https://example.com',
    )
    expect(screen.getByText('@Jane Doe')).toHaveClass('font-semibold')
  })

  it('escapes regex characters in names', () => {
    const odd = { id: 'u2', name: 'A.B (x)' }
    render(<p>{renderWithMentions('@A.B (x) and @AxB (x)', [odd])}</p>)
    expect(document.querySelectorAll('.font-semibold')).toHaveLength(1)
  })
})

describe('mentionIdsIn', () => {
  it('keeps only picked people whose @Name is still in the text, once each', () => {
    const bob = { id: 'u3', name: 'Bob' }
    expect(mentionIdsIn('hey @Jane Doe', [jane, jane, bob])).toEqual(['u1'])
  })
})
