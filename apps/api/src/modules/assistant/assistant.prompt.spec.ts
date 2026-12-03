import { assistantSystemPrompt, pageLine } from './assistant.prompt'

describe('assistantSystemPrompt', () => {
  const prompt = assistantSystemPrompt({ name: 'Dev', universityName: 'KMUTT' })

  it('introduces the Assistant as Noto, the name the student sees', () => {
    expect(prompt).toMatch(/^You are Noto, the Unishare Assistant/)
  })

  it('lets replies use LaTeX, which the drawer renders', () => {
    expect(prompt).toContain('$...$')
    expect(prompt).not.toMatch(/can't show LaTeX/)
  })

  it('has Noto leave a waiting or answered card to the card, and not make a second one', () => {
    expect(prompt).toMatch(/don.t bring either up again/i)
    expect(prompt).toMatch(/already waiting, don.t try again/i)
    // The way out depends on the card: only one with words can be edited.
    expect(prompt).toMatch(/edit the words on that card if it has any/i)
    expect(prompt).toMatch(/press Not now and ask again/i)
  })

  it('says to point at controls when asked where something is', () => {
    expect(prompt).toContain('point_at')
  })

  it('names the functions that draw something, and has Noto wait after asking to pick', () => {
    for (const name of ['practice_quiz', 'show_flashcards', 'ask_choice']) {
      expect(prompt).toContain(name)
    }
    expect(prompt).toMatch(/don.t repeat it in words/i)
    // A failed quiz is reported, not improvised: a quiz Noto invents has no marking and no source.
    expect(prompt).toMatch(/never write the questions or cards out yourself/i)
    expect(prompt).toMatch(/after ask_choice, stop/i)
  })

  it('has Noto name the control but not where it sits, which differs between phone and computer', () => {
    expect(prompt).toMatch(/never write .click here./i)
    expect(prompt).toMatch(/name the control/i)
    expect(prompt).toMatch(/don.t say where it is on the screen/i)
  })

  it('names the student and their university', () => {
    expect(prompt).toContain('You are talking with Dev, a student at KMUTT.')
  })
})

describe('pageLine', () => {
  it('never passes on a chat page', () => {
    expect(pageLine({ route: '/chat/room-1' })).toBeNull()
  })

  it('names the post the student is viewing', () => {
    expect(pageLine({ route: '/posts/p1', postId: 'p1' })).toContain('viewing post p1')
  })
})

describe('pageLine on a course page', () => {
  it('does not send Gemini to the post tools, which only take a post id', () => {
    const line = pageLine({ route: '/courses/c1', courseId: 'c1' })
    expect(line).toContain('viewing course c1')
    expect(line).not.toMatch(/get_post|explain_post/)
  })

  it('still sends Gemini to the post tools on a post page', () => {
    expect(pageLine({ route: '/posts/p1', postId: 'p1' })).toMatch(/get_post or explain_post/)
  })
})
