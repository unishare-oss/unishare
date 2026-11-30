import { ServiceUnavailableException } from '@nestjs/common'
import { z } from 'zod'
import type { PostsService } from '@/modules/posts/posts.service'
import type { PostsRepository } from '@/modules/posts/posts.repository'
import type { CoursesService } from '@/modules/courses/courses.service'
import type { ExamsService } from '@/modules/exams/exams.service'
import { computeYearLevel } from '@/common/utils/academic-year'
import type { AgentTool, SourcePost, ToolContext } from './agent-tool.types'

const SEARCH_LIMIT = 8
const SUMMARY_LENGTH = 500
const DESCRIPTION_LENGTH = 1500
const SAVED_LIMIT = 20
const DAY = 86_400_000

export interface ReadToolDeps {
  posts: Pick<PostsService, 'searchPosts' | 'findOne' | 'chatWithPost'>
  postsRepository: Pick<PostsRepository, 'findSaved'>
  courses: Pick<CoursesService, 'findAll'>
  exams: Pick<ExamsService, 'findInRange'>
  academicStartMonth?: number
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

const cut = (text: string | null | undefined, length: number) =>
  text ? (text.length > length ? `${text.slice(0, length - 1)}…` : text) : undefined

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
        const post = (await deps.posts.findOne(input.postId, ctx.scope, viewer(ctx))) as PostLike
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
      description: "List the courses of the student's department for their current year.",
      input: z.object({}),
      label: () => 'Checking your courses…',
      run: async (ctx) => {
        const { departmentId, enrollmentYear } = ctx.user
        if (!departmentId)
          return { courses: [], note: 'The student has not chosen a department yet' }
        const page = (await deps.courses.findAll(
          { page: 1, limit: 100 },
          ctx.scope,
          departmentId,
        )) as {
          items: { code: string; name: string; yearLevel?: number | null }[]
        }
        const year = enrollmentYear
          ? computeYearLevel(enrollmentYear, new Date(), deps.academicStartMonth ?? 8)
          : null
        const courses = page.items
          .filter((c) => year == null || c.yearLevel == null || c.yearLevel === year)
          .map((c) => ({ code: c.code, name: c.name }))
        return { courses }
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
    },
    {
      ...assistant,
      name: 'list_saved_posts',
      description: "List the student's saved posts, newest first.",
      input: z.object({}),
      label: () => 'Checking your saved posts…',
      run: async (ctx) => {
        const page = (await deps.postsRepository.findSaved(viewer(ctx), ctx.scope, {
          page: 1,
          limit: SAVED_LIMIT,
        })) as { items: PostLike[] }
        return {
          posts: page.items.map((p) => ({
            id: p.id,
            title: titleOf(p),
            courseCode: p.course?.code,
            type: p.type,
          })),
        }
      },
      sources: postsSources,
    },
  ]
}
