import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { ActionIcon } from '@/components/assistant/action-icon'

const svgClass = (name: string | null | undefined) =>
  render(<ActionIcon name={name} />)
    .container.querySelector('svg')
    ?.getAttribute('class') ?? ''

describe('ActionIcon', () => {
  it('draws the post page’s own icon for each reaction', () => {
    expect(svgClass('reaction:LOVE')).toContain('lucide-heart')
    expect(svgClass('reaction:FIRE')).toContain('lucide-flame')
    expect(svgClass('reaction:HELPFUL')).toContain('lucide-thumbs-up')
  })

  it('is decoration: a screen reader hears the button’s words, not the picture', () => {
    const { container } = render(<ActionIcon name="reaction:WOW" />)
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  })

  it.each([
    ['no name', undefined],
    ['null', null],
    ['an empty name', ''],
    ['a reaction this page does not have', 'reaction:ANGRY'],
    ['a kind this page does not know', 'bookmark:save'],
    ['a name with no kind', 'LOVE'],
  ])('draws nothing for %s, so the button is words only', (_label, name) => {
    const { container } = render(<ActionIcon name={name} />)
    expect(container.firstChild).toBeNull()
  })
})
