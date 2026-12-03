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
    myCourses: Record<string, jest.Mock>
    exams: Record<string, jest.Mock>
  }
  let tools: Record<string, AgentTool>

  beforeEach(() => {
    deps = {
      posts: { searchPosts: jest.fn(), findOne: jest.fn(), chatWithPost: jest.fn() },
      postsRepository: { findSaved: jest.fn() },
      myCourses: { getForStudent: jest.fn() },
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

    expect(deps.posts.searchPosts).toHaveBeenCalledWith('variables', SCOPE, 8, 1, undefined)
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

  it('search_posts asks search for that course only, so the limit counts within the course', async () => {
    deps.posts.searchPosts.mockResolvedValue({
      results: [post({ id: 'p2', course: { code: 'CSC165' } })],
    })

    const result = (await tools.search_posts.run(CTX, { query: 'q', courseCode: 'csc165' })) as {
      posts: { id: string }[]
    }

    expect(deps.posts.searchPosts).toHaveBeenCalledWith('q', SCOPE, 8, 1, 'CSC165')
    expect(result.posts.map((p) => p.id)).toEqual(['p2'])
  })

  it('get_post reads the post with the student’s scope and links to it', async () => {
    deps.posts.findOne.mockResolvedValue(post())

    const result = await tools.get_post.run(CTX, { postId: 'p1' })

    // Reading a post for Noto is not the student opening it, so no view is recorded.
    expect(deps.posts.findOne).toHaveBeenCalledWith(
      'p1',
      SCOPE,
      { id: 'u1', role: 'STUDENT' },
      { recordView: false },
    )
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

  it('explain_post does not run post AI chat when FEATURE_AI_CHAT is off', async () => {
    tools = Object.fromEntries(
      readTools({ ...deps, aiChatEnabled: () => false } as never).map((t) => [t.name, t]),
    )

    await expect(tools.explain_post.run(CTX, { postId: 'p1', question: 'q' })).resolves.toEqual({
      error: 'Explanations are unavailable right now',
    })
    expect(deps.posts.chatWithPost).not.toHaveBeenCalled()
  })

  // The same list as the My Courses panel: the year's courses minus those the student removed,
  // plus those they added. list_my_exams already uses it, so the two answers agree.
  it('list_my_courses lists the student’s own courses, the same as My Courses', async () => {
    deps.myCourses.getForStudent.mockResolvedValue({
      academicYear: 2026,
      automatic: [],
      removed: [],
      added: [],
      final: [
        { id: 'c1', code: 'CSC102', name: 'Intro' },
        { id: 'c9', code: 'CSC261', name: 'Statistics', yearLevel: 1 },
      ],
      confirmed: true,
    })

    const result = await tools.list_my_courses.run(CTX, {})

    expect(deps.myCourses.getForStudent).toHaveBeenCalledWith(CTX.user.id)
    expect(result).toEqual({
      courses: [
        { id: 'c1', code: 'CSC102', name: 'Intro' },
        { id: 'c9', code: 'CSC261', name: 'Statistics' },
      ],
    })
    // The same courses are drawn as a list with Open buttons.
    const surface = tools.list_my_courses.surface!(result, {})
    expect(surface?.kind).toBe('courses')
    expect(JSON.stringify(surface?.messages)).toContain('"courseId":"c9"')
  })

  it('draws no list for an empty result', () => {
    expect(tools.list_my_courses.surface!({ courses: [] }, {})).toBeUndefined()
    expect(tools.list_my_exams.surface!({ exams: [] }, {})).toBeUndefined()
  })

  it('list_my_exams draws the exams it found', () => {
    const surface = tools.list_my_exams.surface!(
      { exams: [{ course: 'CSC102 Intro', title: 'Final', startsAt: '2026-12-10T02:00:00.000Z' }] },
      {},
    )
    expect(surface?.kind).toBe('exams')
    expect(JSON.stringify(surface?.messages)).toContain('2026-12-10T02:00:00.000Z')
  })

  it('list_my_courses explains when the student has no department', async () => {
    const result = await tools.list_my_courses.run(
      { ...CTX, user: { ...CTX.user, departmentId: null } },
      {},
    )
    expect(result).toEqual({ courses: [], note: 'The student has not chosen a department yet' })
    expect(deps.myCourses.getForStudent).not.toHaveBeenCalled()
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

  it('list_saved_posts lists a page of 20 saved posts in scope, and says how many there are', async () => {
    deps.postsRepository.findSaved.mockResolvedValue({
      items: [post()],
      total: 21,
      page: 1,
      limit: 20,
      totalPages: 2,
    })

    const result = await tools.list_saved_posts.run(CTX, {})

    expect(deps.postsRepository.findSaved).toHaveBeenCalledWith(
      { id: 'u1', role: 'STUDENT' },
      SCOPE,
      { page: 1, limit: 20 },
    )
    expect(result).toEqual({
      posts: [{ id: 'p1', title: 'Week 1: Variables', courseCode: 'CSC102', type: 'NOTE' }],
      total: 21,
      page: 1,
      totalPages: 2,
    })
  })

  it('list_saved_posts reads a later page when asked', async () => {
    deps.postsRepository.findSaved.mockResolvedValue({
      items: [],
      total: 21,
      page: 2,
      limit: 20,
      totalPages: 2,
    })

    await tools.list_saved_posts.run(CTX, { page: 2 })

    expect(deps.postsRepository.findSaved.mock.calls[0][2]).toEqual({ page: 2, limit: 20 })
    expect(tools.list_saved_posts.input.safeParse({ page: 0 }).success).toBe(false)
  })

  // The repository orders by when the post was published, not when it was saved.
  it('list_saved_posts tells Gemini the order is by when each post was published', () => {
    expect(tools.list_saved_posts.description).toMatch(/published/i)
    expect(tools.list_saved_posts.description).not.toMatch(/newest first/i)
  })

  it('cuts a long summary without splitting an emoji', async () => {
    deps.posts.searchPosts.mockResolvedValue({
      results: [post({ summary: `${'a'.repeat(498)}😀${'b'.repeat(10)}` })],
    })

    const result = (await tools.search_posts.run(CTX, { query: 'x' })) as {
      posts: { summary: string }[]
    }

    const summary = result.posts[0].summary
    expect(summary.endsWith('…')).toBe(true)
    // No lone surrogate: every code unit pair is whole.
    expect(summary).not.toMatch(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/,
    )
    expect([...summary].length).toBeLessThanOrEqual(500)
  })

  it('gives every read tool a short status label', () => {
    for (const tool of Object.values(tools)) expect(tool.label({})).toMatch(/…$/)
  })
})
