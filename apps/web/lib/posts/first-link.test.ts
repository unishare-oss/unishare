import { describe, expect, it } from 'vitest'
import { firstLink, linkHost, plainExcerpt } from './first-link'
import linkCandidateCases from '@fixtures/link-candidate-cases.json'

describe('firstLink', () => {
  it.each(linkCandidateCases)(
    'matches shared link case: $name',
    ({ description, expectedFirstLink }) => {
      expect(firstLink(description)).toBe(expectedFirstLink)
    },
  )

  it.each([
    ['a bare link', 'Try https://visualgo.net/en/heap today', 'https://visualgo.net/en/heap'],
    ['the first of two', 'https://a.test/1 and https://b.test/2', 'https://a.test/1'],
    ['a link ending a sentence', 'See https://a.test/notes.', 'https://a.test/notes'],
    ['a markdown link', 'Read [the notes](https://a.test/n) first', 'https://a.test/n'],
    [
      'a link with parentheses in its path',
      'See https://en.wikipedia.org/wiki/Heap_(data_structure) for more',
      'https://en.wikipedia.org/wiki/Heap_(data_structure)',
    ],
    [
      'a markdown link to a path with parentheses',
      'Read [heaps](https://en.wikipedia.org/wiki/Heap_(data_structure)) first',
      'https://en.wikipedia.org/wiki/Heap_(data_structure)',
    ],
    ['a link inside parentheses', 'Notes (see https://a.test/n) here', 'https://a.test/n'],
    ['a link in angle brackets', 'Here <https://a.test/x>', 'https://a.test/x'],
    ['plain http', 'old site http://a.test', 'http://a.test/'],
  ])('finds %s', (_name, text, expected) => {
    expect(firstLink(text)).toBe(expected)
  })

  it.each([
    ['no text', null],
    ['text without a link', 'Just some notes about heaps'],
    ['a scheme that is not the web', 'ftp://a.test/file'],
  ])('finds nothing in %s', (_name, text) => {
    expect(firstLink(text)).toBeNull()
  })
})

describe('linkHost', () => {
  it('shows the host without www', () => {
    expect(linkHost('https://www.youtube.com/watch?v=1')).toBe('youtube.com')
  })
})

describe('plainExcerpt', () => {
  it('drops markdown and collapses whitespace', () => {
    expect(plainExcerpt('# Heaps\n\n**Key** idea: see [this](https://a.test)\n- one')).toBe(
      'Heaps Key idea: see this - one',
    )
  })
})
