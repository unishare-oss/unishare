import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AiReply } from '@/components/ai/ai-reply'

describe('AiReply leaves code alone when it converts math delimiters', () => {
  it('keeps a backslash-paren example inside a fenced block', () => {
    const { container } = render(<AiReply>{'```python\nx = r"\\(foo\\)"\n```'}</AiReply>)

    expect(container.querySelector('pre')?.textContent).toBe('x = r"\\(foo\\)"')
    expect(container.querySelector('.katex')).toBeNull()
  })

  it('keeps a backslash-bracket example inside a fenced block', () => {
    const { container } = render(<AiReply>{'```\n\\[ literal \\]\n```'}</AiReply>)

    expect(container.querySelector('pre')?.textContent).toBe('\\[ literal \\]')
  })

  it('keeps delimiters inside inline code', () => {
    const { container } = render(<AiReply>{'Write `\\(x\\)` for inline math.'}</AiReply>)

    expect(container.querySelector('code')?.textContent).toBe('\\(x\\)')
    expect(container.querySelector('.katex')).toBeNull()
  })

  it('keeps delimiters inside a fence that is still being written', () => {
    const { container } = render(<AiReply>{'```python\nx = r"\\(foo\\)"'}</AiReply>)

    expect(container.textContent).toContain('\\(foo\\)')
    expect(container.querySelector('.katex')).toBeNull()
  })

  it('still converts a formula in the prose around a code block', () => {
    const { container } = render(
      <AiReply>{'It is \\(x^2\\) here.\n\n```\nplain\n```\n\nAnd \\(y\\) there.'}</AiReply>,
    )

    expect(container.querySelectorAll('.katex')).toHaveLength(2)
    expect(container.querySelector('pre')?.textContent).toBe('plain')
  })
})

describe('AiReply math for assistive technology', () => {
  it('keeps the MathML copy that screen readers read', () => {
    const { container } = render(<AiReply>{'The answer is $x^2$.'}</AiReply>)

    expect(container.querySelector('math')).not.toBeNull()
    expect(container.querySelector('msup')).not.toBeNull()
    // The drawn copy is hidden from them, which is why the MathML copy has to survive.
    expect(container.querySelector('.katex-html')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('keeps the TeX source on the formula for tools that read it', () => {
    const { container } = render(<AiReply>{'See $\\frac{a}{b}$.'}</AiReply>)

    expect(container.querySelector('annotation')?.textContent).toBe('\\frac{a}{b}')
  })

  it('still makes no link from a formula', () => {
    const { container } = render(<AiReply>{'See $\\href{https://evil.example}{notes}$.'}</AiReply>)

    expect(container.querySelector('a')).toBeNull()
  })
})

// remark-math reads `$$` at the start of a line as a fence: the rest of that line is dropped as its
// info string, and only a line of `$$` alone closes it. Models often write display math without
// those lines of their own.
describe('AiReply renders display math whose $$ share a line with the formula', () => {
  // Gemini's own answer to "what is the sum of 1 to n, and why does it work?".
  const aligned = [
    'Write the sum forward, and then write it backward directly underneath:',
    '',
    '$$\\begin{aligned}',
    'S &= 1 &+ 2 &+ \\dots &+ n \\\\',
    'S &= n &+ (n - 1) &+ \\dots &+ 1',
    '\\end{aligned}$$',
    '',
    'Now, add the two equations column by column.',
  ].join('\n')

  it('renders an aligned block with no error, and keeps the next paragraph as text', () => {
    const { container } = render(<AiReply>{aligned}</AiReply>)

    expect(container.querySelector('.katex-error')).toBeNull()
    expect(container.querySelector('.katex')).not.toBeNull()
    expect(screen.getByText('Now, add the two equations column by column.').tagName).toBe('P')
  })

  it('renders a block opened on its own line but closed after the formula', () => {
    const { container } = render(
      <AiReply>{'Here:\n\n$$\nx = 1 \\\\\ny = 2\\end{aligned}$$\n\nDone.'}</AiReply>,
    )

    expect(container.querySelector('.katex-error')?.textContent ?? '').not.toContain('Done.')
    expect(screen.getByText('Done.').tagName).toBe('P')
  })

  it('leaves one-line $$ math and a block already on its own lines as they were', () => {
    const { container } = render(
      <AiReply>{'Total: $$S = \\frac{n(n+1)}{2}$$\n\n$$\na^2 + b^2 = c^2\n$$'}</AiReply>,
    )

    expect(container.querySelectorAll('.katex')).toHaveLength(2)
    expect(container.querySelector('.katex-error')).toBeNull()
  })

  it('leaves $$ inside a code block alone', () => {
    const { container } = render(<AiReply>{'```\n$$a\nb$$\n```'}</AiReply>)

    expect(container.querySelector('pre')?.textContent).toBe('$$a\nb$$')
  })
})
