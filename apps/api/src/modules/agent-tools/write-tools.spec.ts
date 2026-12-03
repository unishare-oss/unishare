import { NotFoundException } from '@nestjs/common'
import { COMMENT_LIMITS, REQUEST_LIMITS } from '@unishare/config'
import { writeTools } from './write-tools'
import { editableFields } from './fields'
import type { AgentTool, ToolContext } from './agent-tool.types'

const SCOPE = { kind: 'university' as const, universityId: 'k' }
const CTX: ToolContext = {
  user: { id: 'u1', role: 'STUDENT', departmentId: 'd1', enrollmentYear: 2026 },
  scope: SCOPE,
}
const POST = { id: 'p1', title: 'Week 1: Variables', course: { code: 'CSC102' } }

describe('write tools', () => {
  let deps: {
    posts: Record<string, jest.Mock>
    comments: Record<string, jest.Mock>
    postRequests: Record<string, jest.Mock>
    courses: Record<string, jest.Mock>
  }
  let tools: Record<string, AgentTool>

  beforeEach(() => {
    deps = {
      posts: {
        findOne: jest.fn().mockResolvedValue(POST),
        toggleReaction: jest.fn(),
        savePost: jest.fn(),
        unsavePost: jest.fn(),
      },
      comments: { create: jest.fn() },
      postRequests: { create: jest.fn() },
      courses: {
        findAll: jest.fn().mockResolvedValue({
          items: [{ id: 'c209', code: 'CSC209', name: 'Data Structures' }],
        }),
      },
    }
    tools = Object.fromEntries(writeTools(deps as never).map((t) => [t.name, t]))
  })

  it('offers the five write tools, all for the Assistant only', () => {
    expect(Object.keys(tools)).toEqual([
      'comment_on_post',
      'react_to_post',
      'save_post',
      'unsave_post',
      'create_request',
    ])
    for (const tool of Object.values(tools)) {
      expect(tool.kind).toBe('write')
      expect(tool.surfaces).toEqual(['assistant'])
      expect(tool.describe).toBeDefined()
    }
  })

  describe('describe: the confirm card text, read with the student’s scope', () => {
    it.each([
      [
        'comment_on_post',
        { postId: 'p1', body: 'Thanks!' },
        'Comment “Thanks!” on Week 1: Variables',
        'Post comment',
      ],
      [
        'react_to_post',
        { postId: 'p1', type: 'HELPFUL' },
        'React Helpful to Week 1: Variables',
        'React Helpful',
      ],
      ['save_post', { postId: 'p1' }, 'Save Week 1: Variables', 'Save post'],
      ['unsave_post', { postId: 'p1' }, 'Remove Week 1: Variables from saved', 'Remove from saved'],
    ])('%s', async (name, input, summary, confirmLabel) => {
      await expect(tools[name].describe!(CTX, input)).resolves.toEqual({
        summary,
        confirmLabel,
        targetType: 'post',
        targetId: 'p1',
      })
      expect(deps.posts.findOne).toHaveBeenCalledWith(
        'p1',
        SCOPE,
        { id: 'u1', role: 'STUDENT' },
        { recordView: false },
      )
    })

    // Reacting toggles: the same reaction again removes it, so the card and its button say what
    // confirming will do.
    it.each([
      ['HELPFUL', 'Remove your Helpful from Week 1: Variables', 'Remove reaction'],
      ['LOVE', 'Change your reaction on Week 1: Variables from Helpful to Love', 'Change to Love'],
    ])(
      'react_to_post says what %s does when the student already reacted',
      async (type, summary, confirmLabel) => {
        deps.posts.findOne.mockResolvedValue({ ...POST, userReaction: 'HELPFUL' })

        const described = await tools.react_to_post.describe!(CTX, { postId: 'p1', type })

        expect(described.summary).toBe(summary)
        expect(described.confirmLabel).toBe(confirmLabel)
      },
    )

    it('create_request finds the course by code in the student’s department', async () => {
      const described = await tools.create_request.describe!(CTX, {
        courseCode: 'csc209',
        title: 'Hash table notes',
      })
      expect(described).toEqual({
        summary: 'Ask for “Hash table notes” in CSC209',
        confirmLabel: 'Send request',
        targetType: 'course',
        targetId: 'c209',
        args: { courseCode: 'csc209', title: 'Hash table notes', courseId: 'c209' },
      })
      expect(deps.courses.findAll).toHaveBeenCalledWith({ page: 1, limit: 100 }, SCOPE, 'd1')
    })

    it('create_request shows the description on the card, since it is published as written', async () => {
      const described = await tools.create_request.describe!(CTX, {
        courseCode: 'CSC209',
        title: 'Hash table notes',
        description: 'Week 5 lecture, please',
      })
      expect(described.summary).toBe(
        'Ask for “Hash table notes” in CSC209, saying “Week 5 lecture, please”',
      )
    })

    it('fails for a post the student cannot see, so no action is saved', async () => {
      deps.posts.findOne.mockRejectedValue(new NotFoundException('Post not found'))
      await expect(tools.save_post.describe!(CTX, { postId: 'p9' })).rejects.toThrow(
        NotFoundException,
      )
    })

    it('fails for a course code the student does not have', async () => {
      await expect(
        tools.create_request.describe!(CTX, { courseCode: 'XYZ999', title: 't' }),
      ).rejects.toThrow(NotFoundException)
    })
  })

  describe('run: the normal scoped services, only after the student confirms', () => {
    it('comment_on_post creates the comment as the student', async () => {
      await tools.comment_on_post.run(CTX, { postId: 'p1', body: 'Thanks!' })
      expect(deps.comments.create).toHaveBeenCalledWith('p1', { content: 'Thanks!' }, 'u1', SCOPE)
    })

    it('react_to_post reacts as the student', async () => {
      await tools.react_to_post.run(CTX, { postId: 'p1', type: 'HELPFUL' })
      expect(deps.posts.toggleReaction).toHaveBeenCalledWith(
        'p1',
        { type: 'HELPFUL' },
        'u1',
        SCOPE,
        'STUDENT',
      )
    })

    it('save_post and unsave_post change the student’s saved posts', async () => {
      await tools.save_post.run(CTX, { postId: 'p1' })
      await tools.unsave_post.run(CTX, { postId: 'p1' })
      expect(deps.posts.savePost).toHaveBeenCalledWith('p1', 'u1', SCOPE)
      expect(deps.posts.unsavePost).toHaveBeenCalledWith('p1', 'u1')
    })

    it('create_request asks for notes in the course found when it was described', async () => {
      await tools.create_request.run(CTX, {
        courseCode: 'csc209',
        title: 'Hash table notes',
        description: 'Week 5 please',
        courseId: 'c209',
      })
      expect(deps.postRequests.create).toHaveBeenCalledWith(
        { courseId: 'c209', title: 'Hash table notes', description: 'Week 5 please' },
        'u1',
        SCOPE,
      )
    })
  })

  it('names the reaction’s own icon for the react button, and gives the others none', () => {
    expect(tools.react_to_post.confirmIcon!({ postId: 'p1', type: 'FIRE' })).toBe('reaction:FIRE')
    for (const name of ['comment_on_post', 'save_post', 'unsave_post', 'create_request']) {
      expect(tools[name].confirmIcon).toBeUndefined()
    }
  })

  it('marks what the student may change on the card: the words, never the target', () => {
    const keys = (name: string) => editableFields(tools[name].input).map((f) => f.key)
    expect(editableFields(tools.comment_on_post.input)).toEqual([
      {
        key: 'body',
        label: 'Comment',
        maxLength: COMMENT_LIMITS.contentMax,
        required: true,
        multiline: true,
      },
    ])
    expect(editableFields(tools.create_request.input)).toEqual([
      {
        key: 'title',
        label: 'What you need',
        maxLength: REQUEST_LIMITS.titleMax,
        required: true,
        multiline: false,
      },
      {
        key: 'description',
        label: 'Details',
        maxLength: REQUEST_LIMITS.descriptionMax,
        required: false,
        multiline: true,
      },
    ])
    for (const name of ['react_to_post', 'save_post', 'unsave_post']) expect(keys(name)).toEqual([])
  })

  it('limits comments to 2000 characters and only known reactions', () => {
    expect(
      tools.comment_on_post.input.safeParse({ postId: 'p', body: 'a'.repeat(2001) }).success,
    ).toBe(false)
    expect(tools.react_to_post.input.safeParse({ postId: 'p', type: 'ANGRY' }).success).toBe(false)
  })

  it('takes its limits from @unishare/config, counted in characters like the web', () => {
    const body = (text: string) =>
      tools.comment_on_post.input.safeParse({ postId: 'p', body: text }).success
    // 2000 emoji are 4000 UTF-16 units but 2000 characters, which the comment form allows.
    expect(body('😀'.repeat(COMMENT_LIMITS.contentMax))).toBe(true)
    expect(body('😀'.repeat(COMMENT_LIMITS.contentMax + 1))).toBe(false)
    expect(body('   ')).toBe(false)

    const request = (title: string, description?: string) =>
      tools.create_request.input.safeParse({ courseCode: 'CSC209', title, description }).success
    expect(request('a'.repeat(REQUEST_LIMITS.titleMax))).toBe(true)
    expect(request('a'.repeat(REQUEST_LIMITS.titleMax + 1))).toBe(false)
    expect(request('Notes', 'a'.repeat(REQUEST_LIMITS.descriptionMax + 1))).toBe(false)
  })
})
