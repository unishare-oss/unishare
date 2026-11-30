import { describe, expect, it } from 'vitest'
import { charCount, clampChars } from './text-limit'

describe('charCount', () => {
  it('counts an emoji as one character, as the API does', () => {
    const name = 'a'.repeat(99) + '😀'
    expect(name.length).toBe(101)
    expect(charCount(name)).toBe(100)
  })

  it('counts each code point of a joined emoji, as the API does', () => {
    // Man, ZWJ, woman, ZWJ, girl: five code points to class-validator.
    expect(charCount('👨‍👩‍👧')).toBe(5)
  })
})

describe('clampChars', () => {
  it('leaves text that fits alone', () => {
    expect(clampChars('a'.repeat(99) + '😀', 100)).toBe('a'.repeat(99) + '😀')
  })

  it('cuts by character, never inside an emoji', () => {
    const cut = clampChars('a'.repeat(99) + '😀😀', 100)
    expect(cut).toBe('a'.repeat(99) + '😀')
    expect(charCount(cut)).toBe(100)
  })

  it('drops an emoji that would not fit whole', () => {
    expect(clampChars('ab😀', 2)).toBe('ab')
  })
})
