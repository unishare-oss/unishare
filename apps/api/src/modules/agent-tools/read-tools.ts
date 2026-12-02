import { ServiceUnavailableException } from '@nestjs/common'
import { z } from 'zod'
import type { PostsService } from '@/modules/posts/posts.service'
import type { PostsRepository } from '@/modules/posts/posts.repository'
import type { MyCoursesService } from '@/modules/my-courses/my-courses.service'
import type { ExamsService } from '@/modules/exams/exams.service'
import type { AgentTool, SourcePost, ToolContext } from './agent-tool.types'
import { buildCourseList, buildExamList, type CourseRow, type ExamRow } from './surfaces/builders'

const SEARCH_LIMIT = 8
const SUMMARY_LENGTH = 500
const DESCRIPTION_LENGTH = 1500
const SAVED_LIMIT = 20
const DAY = 86_400_000

export interface ReadToolDeps {
  posts: Pick<PostsService, 'searchPosts' | 'findOne' | 'chatWithPost'>
  postsRepository: Pick<PostsRepository, 'findSaved'>
  myCourses: Pick<MyCoursesService, 'getForStudent'>
  exams: Pick<ExamsService, 'findInRange'>
  /** FEATURE_AI_CHAT: explain_post uses the post AI chat, so it follows the same switch. */
  aiChatEnabled?: () => boolean
}

interface PostLike {
  id: string
  title?: string | null
  type?: string
  summary?: string | null
  description?: string | null
  course?: { code?: string; name?: string } | null
  files?: { name: string }[]
}

/** At most `length` characters, counted by code point so an emoji is never split in half. */
function cut(text: string | null | undefined, length: number) {
  if (!text) return undefined
  const chars = Array.from(text)
  return chars.length > length ? `${chars.slice(0, length - 1).join('')}…` : text
}

const titleOf = (post: PostLike) => post.title || 'Untitled post'

function postRow(post: PostLike) {
  return {
    id: post.id,
    title: titleOf(post),
    courseCode: post.course?.code,
    type: post.type,
    ...(post.summary ? { summary: cut(post.summary, SUMMARY_LENGTH) } : {}),
  }
}

const viewer = (ctx: ToolContext) => ({ id: ctx.user.id, role: ctx.user.role as never })

/** The read-only functions the Assistant can call (US-42). Each runs with the student's scope. */
export function readTools(deps: ReadToolDeps): AgentTool[] {
  const assistant = { surfaces: ['assistant'] as AgentTool['surfaces'], kind: 'read' as const }
  const postsSources = (result: unknown): SourcePost[] =>
    ((result as { posts?: { id: string; title: string }[] })?.posts ?? []).map((p) => ({
      id: p.id,
      title: p.title,
    }))

  return [
    {
      ...assistant,
      name: 'search_posts',
      description:
        'Search the notes, past exams and exercises the student can see. Optionally keep one course by its code.',
      input: z.object({
        query: z.string().min(1).max(200).describe('Words to search for'),
        courseCode: z.string().max(20).optional().describe('A course code such as CSC102'),
      }),
      label: () => 'Searching posts…',
      run: async (ctx, input: { query: string; courseCode?: string }) => {
        const code = input.courseCode?.trim().toUpperCase() || undefined
        const { results } = await deps.posts.searchPosts(
          input.query,
          ctx.scope,
          SEARCH_LIMIT,
          1,
          code,
        )
        return { posts: (results as PostLike[]).map(postRow) }
      },
      sources: postsSources,
    },
    {
      ...assistant,
      name: 'get_post',
      description: 'Read one post: its course, description, AI summary and file names.',
      input: z.object({ postId: z.string().min(1).describe('The post id') }),
      label: () => 'Reading a post…',
      run: async (ctx, input: { postId: string }) => {
        // Noto reading a post is not the student opening it, so no view is recorded.
        const post = (await deps.posts.findOne(input.postId, ctx.scope, viewer(ctx), {
          recordView: false,
        })) as PostLike
        return {
          id: post.id,
          title: titleOf(post),
          type: post.type,
          course: [post.course?.code, post.course?.name].filter(Boolean).join(' '),
          description: cut(post.description, DESCRIPTION_LENGTH),
          summary: cut(post.summary, SUMMARY_LENGTH),
          files: (post.files ?? []).map((f) => f.name),
          link: `/posts/${post.id}`,
        }
      },
      sources: (result) => {
        const post = result as { id?: string; title?: string }
        return post?.id ? [{ id: post.id, title: post.title ?? 'Untitled post' }] : []
      },
    },
    {
      ...assistant,
      name: 'explain_post',
      description:
        "Answer a question about one post's files, using the post's own AI chat (it reads the document).",
      input: z.object({
        postId: z.string().min(1).describe('The post id'),
        question: z.string().min(1).max(1000).describe('What the student wants to know'),
      }),
      label: () => 'Reading the document…',
      run: async (ctx, input: { postId: string; question: string }) => {
        if (deps.aiChatEnabled && !deps.aiChatEnabled()) {
          return { error: 'Explanations are unavailable right now' }
        }
        try {
          const reply = await deps.posts.chatWithPost(
            input.postId,
            { messages: [{ role: 'user', content: input.question }] },
            ctx.scope,
          )
          return { postId: input.postId, answer: reply.reply, offTopic: reply.offTopic }
        } catch (err) {
          if (err instanceof ServiceUnavailableException) {
            return { error: 'Explanations are unavailable right now' }
          }
          throw err
        }
      },
    },
    {
      ...assistant,
      name: 'list_my_courses',
      description: 'List the courses the student is taking this year, as on their My Courses list.',
      input: z.object({}),
      label: () => 'Checking your courses…',
      // The My Courses list: the year's courses minus those the student removed, plus those they
      // added. list_my_exams goes by the same list.
      run: async (ctx) => {
        if (!ctx.user.departmentId)
          return { courses: [], note: 'The student has not chosen a department yet' }
        const { final } = await deps.myCourses.getForStudent(ctx.user.id)
        // The id is for the Open button on the drawn list; Gemini can ignore it.
        return { courses: final.map((c) => ({ id: c.id, code: c.code, name: c.name })) }
      },
      surface: (result) => {
        const courses = (result as { courses?: CourseRow[] }).courses ?? []
        return courses.length > 0 ? buildCourseList(courses) : undefined
      },
    },
    {
      ...assistant,
      name: 'list_my_exams',
      description: 'List upcoming exams for the courses the student is taking this year.',
      input: z.object({
        days: z
          .number()
          .int()
          .min(1)
          .max(180)
          .optional()
          .describe('How many days ahead, 30 by default'),
      }),
      label: () => 'Checking your exams…',
      run: async (ctx, input: { days?: number }) => {
        const from = new Date()
        const to = new Date(from.getTime() + (input.days ?? 30) * DAY)
        const exams = (await deps.exams.findInRange(
          from.toISOString(),
          to.toISOString(),
          ctx.scope,
          { studentId: ctx.user.id },
        )) as {
          title: string
          startsAt: Date
          examRoom?: string | null
          course?: { code?: string; name?: string } | null
        }[]
        return {
          exams: exams.map((e) => ({
            course: [e.course?.code, e.course?.name].filter(Boolean).join(' '),
            title: e.title,
            startsAt: new Date(e.startsAt).toISOString(),
            room: e.examRoom ?? undefined,
          })),
        }
      },
      surface: (result) => {
        const exams = (result as { exams?: ExamRow[] }).exams ?? []
        return exams.length > 0 ? buildExamList(exams) : undefined
      },
    },
    {
      ...assistant,
      name: 'list_saved_posts',
      description: `List the student's saved posts, ${SAVED_LIMIT} a page, most recently published first (not by when they were saved). The result says the total and how many pages there are; ask for a later page to see more.`,
      input: z.object({
        page: z.number().int().min(1).optional().describe('Which page, 1 by default'),
      }),
      label: () => 'Checking your saved posts…',
      run: async (ctx, input: { page?: number }) => {
        const result = (await deps.postsRepository.findSaved(viewer(ctx), ctx.scope, {
          page: input.page ?? 1,
          limit: SAVED_LIMIT,
        })) as { items: PostLike[]; total: number; page: number; totalPages: number }
        return {
          posts: result.items.map((p) => ({
            id: p.id,
            title: titleOf(p),
            courseCode: p.course?.code,
            type: p.type,
          })),
          total: result.total,
          page: result.page,
          totalPages: result.totalPages,
        }
      },
      sources: postsSources,
    },
  ]
}
