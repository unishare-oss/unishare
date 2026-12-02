import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { z } from 'zod'
import type { PostsService } from '@/modules/posts/posts.service'
import type { PracticeQuiz } from '@/modules/ai-summary/practice-quiz-surface'
import { PRACTICE_QUIZ_MAX_COUNT } from '@/modules/posts/dto/practice-quiz.dto'
import type { AgentTool, ToolContext } from './agent-tool.types'
import { chars } from './fields'
import {
  buildChoice,
  buildFlashcards,
  CHOICE_OPTION_MAX,
  CHOICE_OPTIONS_MAX,
  CHOICE_OPTIONS_MIN,
  CHOICE_QUESTION_MAX,
  FLASHCARD_BACK_MAX,
  FLASHCARD_FRONT_MAX,
  FLASHCARDS_MAX,
  type Flashcard,
} from './surfaces/builders'

export interface SurfaceToolDeps {
  posts: Pick<PostsService, 'practiceQuiz'>
  /** FEATURE_AI_CHAT: the practice quiz is part of a post's AI chat, so it follows that switch. */
  aiChatEnabled?: () => boolean
}

const FLASHCARD_TITLE_MAX = 80

/** The questions of a built quiz, read back from its components, for Gemini to talk about. */
function questionsOf(quiz: PracticeQuiz) {
  const update = quiz.messages.find((m) => 'updateComponents' in m) as
    { updateComponents: { components: { id: string; text?: unknown }[] } } | undefined
  const components = update?.updateComponents.components ?? []
  return quiz.answers.map((answer, i) => ({
    question: components.find((c) => c.id === `question_${i}`)?.text,
    answer: answer.correctLabel,
    explanation: answer.explanation,
  }))
}

/**
 * Functions whose answer is something the student uses in the drawer: a quiz, flashcards, a
 * choice. The server draws each one (see surfaces/builders.ts); Gemini only supplies words.
 */
export function surfaceTools(deps: SurfaceToolDeps): AgentTool[] {
  return [
    {
      name: 'practice_quiz',
      kind: 'read',
      surfaces: ['assistant'],
      description:
        "Draw practice questions about one post for the student to answer in the chat, built from the post's AI summary. " +
        'Use it when the student asks to be quizzed or tested on a note. The questions appear under your reply; ' +
        "don't repeat them or give away the answers unless the student asks.",
      input: z.object({
        postId: z.string().min(1).describe('The post id'),
        count: z
          .number()
          .int()
          .min(1)
          .max(PRACTICE_QUIZ_MAX_COUNT)
          .optional()
          .describe('How many questions, 3 by default'),
      }),
      label: () => 'Writing practice questions…',
      run: async (ctx: ToolContext, input: { postId: string; count?: number }) => {
        if (deps.aiChatEnabled && !deps.aiChatEnabled()) {
          return { error: 'Practice questions are unavailable right now' }
        }
        try {
          return await deps.posts.practiceQuiz(input.postId, { count: input.count }, ctx.scope)
        } catch (err) {
          if (err instanceof BadRequestException) {
            return {
              error: 'This post has no AI summary yet, so it cannot be turned into questions',
            }
          }
          if (err instanceof ServiceUnavailableException) {
            return { error: 'Practice questions are unavailable right now' }
          }
          if (err instanceof BadGatewayException) {
            return { error: 'Practice questions could not be written just now. Try again.' }
          }
          throw err
        }
      },
      surface: (result) => {
        const quiz = result as Partial<PracticeQuiz>
        return quiz.messages && quiz.answers
          ? { kind: 'practice_quiz', messages: quiz.messages, answers: quiz.answers }
          : undefined
      },
      forModel: (result) => {
        const quiz = result as Partial<PracticeQuiz> & { error?: string }
        if (!quiz.messages || !quiz.answers) return result
        return {
          shown: 'practice quiz',
          questions: questionsOf(quiz as PracticeQuiz),
          note: 'The student answers these in the chat and checks each answer there.',
        }
      },
    },
    {
      name: 'show_flashcards',
      kind: 'ui',
      surfaces: ['assistant'],
      description:
        'Show flashcards: a question or term on the front, its answer on the back, which the student reveals. ' +
        'Write the cards only from what get_post or explain_post returned in this chat, never from general knowledge. ' +
        'The cards appear under your reply; say in one sentence what they cover.',
      input: z.object({
        title: chars(FLASHCARD_TITLE_MAX, { min: 1 }).describe('What the cards are about'),
        cards: z
          .array(
            z.object({
              front: chars(FLASHCARD_FRONT_MAX, { min: 1 }).describe('The question or term'),
              back: chars(FLASHCARD_BACK_MAX, { min: 1 }).describe('The answer'),
            }),
          )
          .min(1)
          .max(FLASHCARDS_MAX),
      }),
      label: () => 'Making flashcards…',
      run: async (_ctx, input: { title: string; cards: Flashcard[] }) => ({
        shown: 'flashcards',
        count: input.cards.length,
      }),
      surface: (_result, input: { title: string; cards: Flashcard[] }) =>
        buildFlashcards(input.title, input.cards),
    },
    {
      name: 'ask_choice',
      kind: 'ui',
      surfaces: ['assistant'],
      description:
        'Ask the student to pick one of a few options, shown as buttons: which course, which post, which kind of help. ' +
        'Use it instead of a question they would have to type an answer to. Then stop: their pick arrives as their next message.',
      input: z.object({
        question: chars(CHOICE_QUESTION_MAX, { min: 1 }).describe('What to ask'),
        options: z
          .array(chars(CHOICE_OPTION_MAX, { min: 1 }))
          .min(CHOICE_OPTIONS_MIN)
          .max(CHOICE_OPTIONS_MAX)
          .refine((options) => new Set(options).size === options.length, {
            message: 'Options must be different',
          })
          .describe('The options, each a few words'),
      }),
      label: () => 'Asking you to pick…',
      run: async () => ({
        shown: 'choices',
        note: "Stop here and wait. The student's pick arrives as their next message.",
      }),
      surface: (_result, input: { question: string; options: string[] }) =>
        buildChoice(input.question, input.options),
    },
  ]
}
