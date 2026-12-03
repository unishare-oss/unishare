import { buildFlashcardPrompt, FLASHCARD_LIMITS, parseFlashcards } from './flashcards'

const card = (front: string, back: string) => ({ front, back })

describe('parseFlashcards', () => {
  it('reads a JSON array of cards, trimming each side', () => {
    const reply = JSON.stringify([
      card('  What is a stack? ', ' Last in, first out '),
      card('Queue?', 'FIFO'),
    ])
    expect(parseFlashcards(reply, 2)).toEqual([
      card('What is a stack?', 'Last in, first out'),
      card('Queue?', 'FIFO'),
    ])
  })

  it('finds the array when the model wraps it in words or a code fence', () => {
    const reply = 'Here you go:\n```json\n' + JSON.stringify([card('Q?', 'A')]) + '\n```'
    expect(parseFlashcards(reply, 1)).toEqual([card('Q?', 'A')])
  })

  it('keeps only as many cards as were asked for', () => {
    const reply = JSON.stringify([card('1?', 'a'), card('2?', 'b'), card('3?', 'c')])
    expect(parseFlashcards(reply, 2)).toHaveLength(2)
  })

  it.each([
    ['no JSON at all', 'I could not do that.', /Invalid response format/],
    ['an empty list', '[]', /no flashcards/],
    ['something that is not a list of cards', '[1, 2]', /has no front/],
    ['a card with no front', JSON.stringify([{ back: 'A' }]), /Card 1 has no front/],
    ['a card with a blank back', JSON.stringify([card('Q?', '   ')]), /Card 1 has no back/],
    ['a back that is not text', JSON.stringify([{ front: 'Q?', back: 5 }]), /Card 1 has no back/],
    [
      'a front that is too long',
      JSON.stringify([card('x'.repeat(FLASHCARD_LIMITS.frontMax + 1), 'A')]),
      /front over/,
    ],
    [
      'a back that is too long',
      JSON.stringify([card('Q?', 'x'.repeat(FLASHCARD_LIMITS.backMax + 1))]),
      /back over/,
    ],
  ])('refuses %s', (_name, reply, message) => {
    expect(() => parseFlashcards(reply, 3)).toThrow(message)
  })

  it('counts characters like the API does, so a back of emoji at the limit is fine', () => {
    const atLimit = '😀'.repeat(FLASHCARD_LIMITS.backMax)
    expect(parseFlashcards(JSON.stringify([card('Q?', atLimit)]), 1)).toHaveLength(1)
    expect(() => parseFlashcards(JSON.stringify([card('Q?', atLimit + '😀')]), 1)).toThrow(
      /back over/,
    )
  })

  it('does not trim a long back to fit: it asks again instead', () => {
    const long = 'x'.repeat(FLASHCARD_LIMITS.backMax + 50)
    expect(() => parseFlashcards(JSON.stringify([card('Q?', long)]), 1)).toThrow()
  })

  it('accepts a set a card or two short, but not one with fewer than half the cards', () => {
    const cards = (n: number) =>
      JSON.stringify(Array.from({ length: n }, (_, i) => card(`Q${i}?`, 'A')))
    expect(parseFlashcards(cards(3), 6)).toHaveLength(3)
    expect(parseFlashcards(cards(5), 6)).toHaveLength(5)
    expect(() => parseFlashcards(cards(2), 6)).toThrow(/2 of 6 flashcards/)
    expect(() => parseFlashcards(cards(1), 6)).toThrow(/1 of 6 flashcards/)
    expect(parseFlashcards(cards(1), 1)).toHaveLength(1)
  })

  it('refuses a reply whose JSON is broken', () => {
    expect(() => parseFlashcards('[{"front": "Q?", "back": "an "unquoted" word"}]', 1)).toThrow()
  })
})

describe('buildFlashcardPrompt', () => {
  it('asks for the number of cards and states the limits the cards are checked against', () => {
    const prompt = buildFlashcardPrompt(7)
    expect(prompt).toContain('exactly 7 flashcards')
    expect(prompt).toContain(String(FLASHCARD_LIMITS.frontMax))
    expect(prompt).toContain(String(FLASHCARD_LIMITS.backMax))
  })

  it('leaves a place for the material and tells the model to stay inside it', () => {
    const prompt = buildFlashcardPrompt(3)
    expect(prompt).toContain('{TEXT}')
    expect(prompt).toMatch(/only what the material says/i)
  })

  it('does not tell the model to reach outside the material, even for an activity', () => {
    // A summary of "Calculus final exam on Friday" must give cards about the exam, not calculus
    // facts it never contained.
    const prompt = buildFlashcardPrompt(3)
    expect(prompt).not.toMatch(/general cards/i)
    expect(prompt).not.toMatch(/overall subject/i)
    expect(prompt).toMatch(/nothing it does not say/i)
  })
})
