import { NotFoundException } from '@nestjs/common'
import { z } from 'zod'
import { COMMENT_LIMITS, COURSE_LIMITS, REQUEST_LIMITS } from '@unishare/config'
import { ReactionType } from '@/generated/prisma/client'
import type { PostsService } from '@/modules/posts/posts.service'
import type { CommentsService } from '@/modules/posts/comments/comments.service'
import type { PostRequestsService } from '@/modules/post-requests/post-requests.service'
import type { CoursesService } from '@/modules/courses/courses.service'
import type { AgentTool, ToolContext, WriteDescription } from './agent-tool.types'
import { chars, editable } from './fields'

export interface WriteToolDeps {
  posts: Pick<PostsService, 'findOne' | 'toggleReaction' | 'savePost' | 'unsavePost'>
  comments: Pick<CommentsService, 'create'>
  postRequests: Pick<PostRequestsService, 'create'>
  courses: Pick<CoursesService, 'findAll'>
}

const viewer = (ctx: ToolContext) => ({ id: ctx.user.id, role: ctx.user.role as never })

/** The names the post page shows for each reaction. */
const REACTION_LABELS: Record<ReactionType, string> = {
  HELPFUL: 'Helpful',
  LOVE: 'Love',
  FIRE: 'Fire',
  WOW: 'Wow',
  SALUTE: 'Salute',
  FUNNY: 'Funny',
}

/**
 * The functions that change data (US-43). Gemini can only propose them: the student's Confirm
 * click runs them, with exactly the arguments that were shown, through the normal services.
 */
export function writeTools(deps: WriteToolDeps): AgentTool[] {
  const write = { surfaces: ['assistant'] as AgentTool['surfaces'], kind: 'write' as const }

  // Describing a card reads the post; that is not the student opening it, so no view is recorded.
  const readPost = (ctx: ToolContext, postId: string) =>
    deps.posts.findOne(postId, ctx.scope, viewer(ctx), { recordView: false })

  async function postTitle(ctx: ToolContext, postId: string) {
    const post = (await readPost(ctx, postId)) as {
      title?: string | null
    }
    return post.title || 'this post'
  }

  const aboutPost = async (
    ctx: ToolContext,
    postId: string,
    words: (title: string) => string,
    confirmLabel: string,
  ): Promise<WriteDescription> => ({
    summary: words(await postTitle(ctx, postId)),
    confirmLabel,
    targetType: 'post',
    targetId: postId,
  })

  return [
    {
      ...write,
      name: 'comment_on_post',
      description: 'Comment on a post as the student. The student must confirm it first.',
      input: z.object({
        postId: z.string().min(1),
        body: editable(
          chars(COMMENT_LIMITS.contentMax, { min: 1 }).describe('The comment text'),
          'Comment',
          { multiline: true },
        ),
      }),
      label: () => 'Preparing a comment…',
      describe: (ctx, input: { postId: string; body: string }) =>
        aboutPost(
          ctx,
          input.postId,
          (title) => `Comment “${input.body}” on ${title}`,
          'Post comment',
        ),
      run: (ctx, input: { postId: string; body: string }) =>
        deps.comments.create(input.postId, { content: input.body }, ctx.user.id, ctx.scope),
    },
    {
      ...write,
      name: 'react_to_post',
      description:
        'React to a post as the student (toggles: the same reaction again removes it). The student must confirm it first.',
      input: z.object({
        postId: z.string().min(1),
        type: z.enum(Object.values(ReactionType) as [ReactionType, ...ReactionType[]]),
      }),
      label: () => 'Preparing a reaction…',
      // The same icon the post page shows for this reaction.
      confirmIcon: (input: { postId: string; type: ReactionType }) => `reaction:${input.type}`,
      // A toggle: the card says what Do it will do with the student's current reaction.
      describe: async (ctx, input: { postId: string; type: ReactionType }) => {
        const post = (await readPost(ctx, input.postId)) as {
          title?: string | null
          userReaction?: string | null
        }
        const title = post.title || 'this post'
        const current = post.userReaction as ReactionType | null | undefined
        const label = REACTION_LABELS[input.type] ?? input.type
        const [summary, confirmLabel] =
          current === input.type
            ? [`Remove your ${label} from ${title}`, 'Remove reaction']
            : current
              ? [
                  `Change your reaction on ${title} from ${REACTION_LABELS[current] ?? current} to ${label}`,
                  `Change to ${label}`,
                ]
              : [`React ${label} to ${title}`, `React ${label}`]
        return { summary, confirmLabel, targetType: 'post', targetId: input.postId }
      },
      run: (ctx, input: { postId: string; type: ReactionType }) =>
        deps.posts.toggleReaction(
          input.postId,
          { type: input.type },
          ctx.user.id,
          ctx.scope,
          ctx.user.role as never,
        ),
    },
    {
      ...write,
      name: 'save_post',
      description: "Add a post to the student's saved posts. The student must confirm it first.",
      input: z.object({ postId: z.string().min(1) }),
      label: () => 'Preparing to save…',
      describe: (ctx, input: { postId: string }) =>
        aboutPost(ctx, input.postId, (title) => `Save ${title}`, 'Save post'),
      run: (ctx, input: { postId: string }) =>
        deps.posts.savePost(input.postId, ctx.user.id, ctx.scope),
    },
    {
      ...write,
      name: 'unsave_post',
      description:
        "Remove a post from the student's saved posts. The student must confirm it first.",
      input: z.object({ postId: z.string().min(1) }),
      label: () => 'Preparing to unsave…',
      describe: (ctx, input: { postId: string }) =>
        aboutPost(ctx, input.postId, (title) => `Remove ${title} from saved`, 'Remove from saved'),
      run: (ctx, input: { postId: string }) => deps.posts.unsavePost(input.postId, ctx.user.id),
    },
    {
      ...write,
      name: 'create_request',
      description:
        "Ask classmates for notes in one of the student's courses. The student must confirm it first.",
      input: z.object({
        courseCode: z
          .string()
          .min(1)
          .max(COURSE_LIMITS.codeMax)
          .describe('A course code such as CSC209'),
        title: editable(chars(REQUEST_LIMITS.titleMax, { min: 1 }), 'What you need'),
        description: editable(chars(REQUEST_LIMITS.descriptionMax), 'Details', {
          multiline: true,
        }).optional(),
        // Filled in when the request is described; never taken from Gemini.
        courseId: z.string().optional(),
      }),
      label: () => 'Preparing a request…',
      describe: async (ctx, input: { courseCode: string; title: string; description?: string }) => {
        const page = ctx.user.departmentId
          ? ((await deps.courses.findAll(
              { page: 1, limit: 100 },
              ctx.scope,
              ctx.user.departmentId,
            )) as {
              items: { id: string; code: string }[]
            })
          : { items: [] }
        const course = page.items.find(
          (c) => c.code.toUpperCase() === input.courseCode.toUpperCase(),
        )
        if (!course) throw new NotFoundException('Course not found')
        return {
          summary: `Ask for “${input.title}” in ${course.code}${input.description ? `, saying “${input.description}”` : ''}`,
          confirmLabel: 'Send request',
          targetType: 'course',
          targetId: course.id,
          args: { ...input, courseId: course.id },
        }
      },
      run: (
        ctx,
        input: { courseCode: string; title: string; description?: string; courseId?: string },
      ) => {
        if (!input.courseId) throw new NotFoundException('Course not found')
        return deps.postRequests.create(
          { courseId: input.courseId, title: input.title, description: input.description },
          ctx.user.id,
          ctx.scope,
        )
      },
    },
  ]
}
