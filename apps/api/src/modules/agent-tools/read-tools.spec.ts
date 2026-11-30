import { ServiceUnavailableException } from '@nestjs/common'
import { readTools } from './read-tools'
import type { AgentTool, ToolContext } from './agent-tool.types'

const SCOPE = { kind: 'university' as const, universityId: 'k' }
const CTX: ToolContext = {
  user: { id: 'u1', role: 'STUDENT', departmentId: 'd1', enrollmentYear: 2026 },
  scope: SCOPE,
}

function post(overrides: Record<string, unknown> = {}) {
  return {
    id: 'p1',
    title: 'Week 1: Variables',
    type: 'NOTE',
    description: 'What we covered',
    summary: null,
    course: { code: 'CSC102', name: 'Introduction to Programming' },
    files: [{ name: 'week1.pdf' }],
    ...overrides,
  }
}

describe('read tools', () => {
  let deps: {
    posts: Record<string, jest.Mock>
    postsRepository: Record<string, jest.Mock>
    courses: Record<string, jest.Mock>
    exams: Record<string, jest.Mock>
  }
  let tools: Record<string, AgentTool>

  beforeEach(() => {
    deps = {
      posts: { searchPosts: jest.fn(), findOne: jest.fn(), chatWithPost: jest.fn() },
      postsRepository: { findSaved: jest.fn() },
      courses: { findAll: jest.fn() },
      exams: { findInRange: jest.fn() },
    }
    tools = Object.fromEntries(readTools(deps as never).map((t) => [t.name, t]))
  })

  it('search_posts searches 8 posts in the student’s scope and trims long summaries', async () => {
    deps.posts.searchPosts.mockResolvedValue({
      results: [post({ summary: 'x'.repeat(900) }), post({ id: 'p2', course: { code: 'CSC165' } })],
    })

    const result = (await tools.search_posts.run(CTX, { query: 'variables' })) as {
      posts: { id: string; summary?: string }[]
    }

    expect(deps.posts.searchPosts).toHaveBeenCalledWith('variables', SCOPE, 8)
    expect(result.posts).toHaveLength(2)
    expect(result.posts[0]).toMatchObject({
      id: 'p1',
      title: 'Week 1: Variables',
      courseCode: 'CSC102',
      type: 'NOTE',
    })
    expect(result.posts[0].summary!.length).toBeLessThanOrEqual(500)
    expect(tools.search_posts.sources!(result)).toEqual([
      { id: 'p1', title: 'Week 1: Variables' },
      { id: 'p2', title: 'Week 1: Variables' },
    ])
  })

  it('search_posts looks further when keeping one course, then keeps 8', async () => {
    const others = Array.from({ length: 30 }, (_, i) =>
      post({ id: `o${i}`, course: { code: 'MTH101' } }),
    )
    const wanted = Array.from({ length: 12 }, (_, i) =>
      post({ id: `w${i}`, course: { code: 'CSC165' } }),
    )
    deps.posts.searchPosts.mockResolvedValue({ results: [...others, ...wanted] })

    const result = (await tools.search_posts.run(CTX, { query: 'q', courseCode: 'CSC165' })) as {
      posts: { id: string }[]
    }

    expect(deps.posts.searchPosts).toHaveBeenCalledWith('q', SCOPE, 50)
    expect(result.posts.map((p) => p.id)).toEqual(wanted.slice(0, 8).map((p) => p.id))
  })

  it('search_posts keeps only the course asked for', async () => {
    deps.posts.searchPosts.mockResolvedValue({
      results: [post(), post({ id: 'p2', course: { code: 'CSC165' } })],
    })
    const result = (await tools.search_posts.run(CTX, { query: 'q', courseCode: 'csc165' })) as {
      posts: { id: string }[]
    }
    expect(result.posts.map((p) => p.id)).toEqual(['p2'])
  })

  it('get_post reads the post with the student’s scope and links to it', async () => {
    deps.posts.findOne.mockResolvedValue(post())

    const result = await tools.get_post.run(CTX, { postId: 'p1' })

    expect(deps.posts.findOne).toHaveBeenCalledWith('p1', SCOPE, { id: 'u1', role: 'STUDENT' })
    expect(result).toMatchObject({
      id: 'p1',
      title: 'Week 1: Variables',
      course: 'CSC102 Introduction to Programming',
      files: ['week1.pdf'],
      link: '/posts/p1',
    })
  })

  it('explain_post asks the post’s AI chat, scoped to the student', async () => {
    deps.posts.chatWithPost.mockResolvedValue({
      reply: 'It means…',
      offTopic: false,
      citations: [],
    })

    const result = await tools.explain_post.run(CTX, {
      postId: 'p1',
      question: 'What is a variable?',
    })

    expect(deps.posts.chatWithPost).toHaveBeenCalledWith(
      'p1',
      { messages: [{ role: 'user', content: 'What is a variable?' }] },
      SCOPE,
    )
    expect(result).toMatchObject({ postId: 'p1', answer: 'It means…' })
  })

  it('explain_post says explanations are unavailable when post AI is off', async () => {
    deps.posts.chatWithPost.mockRejectedValue(new ServiceUnavailableException('off'))
    await expect(tools.explain_post.run(CTX, { postId: 'p1', question: 'q' })).resolves.toEqual({
      error: 'Explanations are unavailable right now',
    })
  })

  it('list_my_courses lists the department’s courses for the student’s year', async () => {
    deps.courses.findAll.mockResolvedValue({
      items: [
        { code: 'CSC102', name: 'Intro', yearLevel: 1 },
        { code: 'CSC209', name: 'Data Structures', yearLevel: 2 },
      ],
    })
    const now = new Date('2026-11-11T12:00:00Z')
    jest.useFakeTimers().setSystemTime(now)

    const result = await tools.list_my_courses.run(CTX, {})

    jest.useRealTimers()
    expect(deps.courses.findAll).toHaveBeenCalledWith({ page: 1, limit: 100 }, SCOPE, 'd1')
    expect(result).toEqual({ courses: [{ code: 'CSC102', name: 'Intro' }] })
  })

  it('list_my_courses explains when the student has no department', async () => {
    const result = await tools.list_my_courses.run(
      { ...CTX, user: { ...CTX.user, departmentId: null } },
      {},
    )
    expect(result).toEqual({ courses: [], note: 'The student has not chosen a department yet' })
    expect(deps.courses.findAll).not.toHaveBeenCalled()
  })

  it('list_my_exams lists the next 30 days of exams for the student’s own courses by default', async () => {
    deps.exams.findInRange.mockResolvedValue([
      {
        title: 'Midterm',
        startsAt: new Date('2026-11-14T02:00:00Z'),
        examRoom: 'CB2301',
        course: { code: 'CSC165', name: 'Discrete Mathematics' },
      },
    ])

    const result = await tools.list_my_exams.run(CTX, {})

    const [from, to, scope, filter] = deps.exams.findInRange.mock.calls[0]
    expect(scope).toBe(SCOPE)
    // Same as the calendar's "mine": the student's course list, not the whole department.
    expect(filter).toEqual({ studentId: CTX.user.id })
    const days = (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000
    expect(Math.round(days)).toBe(30)
    expect(result).toEqual({
      exams: [
        {
          course: 'CSC165 Discrete Mathematics',
          title: 'Midterm',
          startsAt: '2026-11-14T02:00:00.000Z',
          room: 'CB2301',
        },
      ],
    })
  })

  it('list_saved_posts lists the student’s newest 20 saved posts in scope', async () => {
    deps.postsRepository.findSaved.mockResolvedValue({ items: [post()] })

    const result = await tools.list_saved_posts.run(CTX, {})

    expect(deps.postsRepository.findSaved).toHaveBeenCalledWith(
      { id: 'u1', role: 'STUDENT' },
      SCOPE,
      { page: 1, limit: 20 },
    )
    expect(result).toEqual({
      posts: [{ id: 'p1', title: 'Week 1: Variables', courseCode: 'CSC102', type: 'NOTE' }],
    })
  })

  it('gives every read tool a short status label', () => {
    for (const tool of Object.values(tools)) expect(tool.label({})).toMatch(/…$/)
  })
})
