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

  it('says to point at controls when asked where something is', () => {
    expect(prompt).toContain('point_at')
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
