import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import type { Content } from '@google/genai'
import type { Prisma } from '@/generated/prisma/client'
import { universityScope } from '@/common/university-scope'
import { AgentToolsService } from '@/modules/agent-tools/agent-tools.service'
import type { ToolContext } from '@/modules/agent-tools/agent-tool.types'
import { AssistantRepository } from './assistant.repository'
import { GeminiAgentService, type AgentEvent, type AgentToolset } from './gemini-agent.service'
import { assistantSystemPrompt, type PageContext } from './assistant.prompt'

export const DAILY_MESSAGE_LIMIT = 50
/** How many messages of a conversation Gemini sees. Older ones stay on the page. */
const HISTORY_SIZE = 30
const DEFAULT_TITLE = 'New chat'
const TITLE_LENGTH = 60

export interface AssistantUser {
  id: string
  name: string
  isAnonymous?: boolean | null
  role?: string | null
  departmentId?: string | null
  enrollmentYear?: number | null
  universityId?: string | null
  universityName?: string | null
}

/** What the page receives: everything the agent streams except the saved-turns record. */
export type AssistantStreamEvent =
  Exclude<AgentEvent, { type: 'turns' }> | { type: 'done'; messageId: string }

interface SavedMessage {
  role: string
  content: string
  parts?: unknown
}

/** A saved message as Gemini history: a reply with function calls replays all of them. */
function toContents(message: SavedMessage): Content[] {
  if (message.role === 'USER') return [{ role: 'user', parts: [{ text: message.content }] }]
  if (Array.isArray(message.parts) && message.parts.length > 0) return message.parts as Content[]
  return [{ role: 'model', parts: [{ text: message.content }] }]
}

function startOfTodayUtc(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
}

/** A conversation title from the first message: trimmed, cut at a word to 60 characters. */
function titleFrom(text: string) {
  const clean = text.trim().replace(/\s+/g, ' ')
  if (clean.length <= TITLE_LENGTH) return clean
  const cut = clean.slice(0, TITLE_LENGTH - 1)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`
}

@Injectable()
export class AssistantService {
  constructor(
    private readonly repo: AssistantRepository,
    private readonly agent: GeminiAgentService,
    private readonly tools: AgentToolsService,
  ) {}

  /** The session user plus what the tools and the prompt need, read fresh from the database. */
  async userFromSession(user: {
    id: string
    name: string
    isAnonymous?: boolean | null
  }): Promise<AssistantUser> {
    const profile = await this.repo.profile(user.id)
    return {
      id: user.id,
      name: user.name,
      isAnonymous: user.isAnonymous ?? false,
      role: profile?.role ?? null,
      departmentId: profile?.departmentId ?? null,
      enrollmentYear: profile?.enrollmentYear ?? null,
      universityId: profile?.universityId ?? null,
      universityName: profile?.university?.name ?? null,
    }
  }

  /** The read tools, bound to the student: every call runs in their university scope. */
  private toolsetFor(user: AssistantUser): AgentToolset {
    const ctx: ToolContext = {
      user: {
        id: user.id,
        role: user.role,
        departmentId: user.departmentId,
        enrollmentYear: user.enrollmentYear,
      },
      scope: universityScope({ role: user.role, universityId: user.universityId }),
    }
    return {
      declarations: this.tools.geminiDeclarations(),
      run: (name, args) => this.tools.runForAssistant(ctx, name, args),
      label: (name, args) => this.tools.labelFor(name, args),
    }
  }

  private assertStudent(user: AssistantUser) {
    if (user.isAnonymous) throw new ForbiddenException('Sign in to use the Assistant')
  }

  private async ownConversation(id: string, user: AssistantUser) {
    const conversation = await this.repo.findConversation(id, user.id)
    if (!conversation) throw new NotFoundException('Conversation not found')
    return conversation
  }

  private remaining(user: AssistantUser) {
    return this.repo
      .countUserMessagesSince(user.id, startOfTodayUtc())
      .then((sent: number) => Math.max(0, DAILY_MESSAGE_LIMIT - sent))
  }

  async status(user: AssistantUser) {
    this.assertStudent(user)
    return { enabled: this.agent.enabled, remainingToday: await this.remaining(user) }
  }

  async listConversations(user: AssistantUser) {
    this.assertStudent(user)
    return this.repo.listConversations(user.id)
  }

  async createConversation(user: AssistantUser) {
    this.assertStudent(user)
    return this.repo.createConversation(user.id)
  }

  async rename(id: string, user: AssistantUser, title: string) {
    this.assertStudent(user)
    await this.ownConversation(id, user)
    return this.repo.renameConversation(id, title.trim())
  }

  async remove(id: string, user: AssistantUser) {
    this.assertStudent(user)
    await this.ownConversation(id, user)
    await this.repo.deleteConversation(id)
  }

  async getMessages(id: string, user: AssistantUser) {
    this.assertStudent(user)
    await this.ownConversation(id, user)
    return this.repo.listMessages(id)
  }

  /**
   * Saves the student's message and streams the reply. Every check runs on the first `next()`,
   * before anything is saved or sent, so the controller can still answer with a status code.
   * The reply is saved when it ends, also when it is stopped or fails midway.
   */
  async *sendMessage(
    id: string,
    user: AssistantUser,
    text: string,
    signal?: AbortSignal,
    context?: PageContext,
  ): AsyncGenerator<AssistantStreamEvent> {
    this.assertStudent(user)
    if (!this.agent.enabled) throw new ServiceUnavailableException('The Assistant is turned off')
    const conversation = await this.ownConversation(id, user)
    if ((await this.remaining(user)) <= 0) {
      throw new HttpException(
        `You've reached today's limit of ${DAILY_MESSAGE_LIMIT} messages. Try again tomorrow.`,
        HttpStatus.TOO_MANY_REQUESTS,
      )
    }

    await this.repo.addMessage(id, 'USER', text)
    if (conversation.title === DEFAULT_TITLE)
      await this.repo.renameConversation(id, titleFrom(text))

    const history: Content[] = (await this.repo.recentMessages(id, HISTORY_SIZE)).flatMap(
      (m: SavedMessage) => toContents(m),
    )

    let reply = ''
    let turns: Content[] | undefined
    let finished = false
    try {
      const events = this.agent.stream(
        history,
        assistantSystemPrompt(user, context),
        signal,
        this.toolsetFor(user),
      )
      for await (const event of events) {
        if (event.type === 'turns') {
          turns = event.contents
          continue
        }
        if (event.type === 'text') reply += event.delta
        yield event
      }
      finished = true
      const saved = turns
        ? await this.repo.addMessage(id, 'MODEL', reply, turns as unknown as Prisma.InputJsonValue)
        : await this.repo.addMessage(id, 'MODEL', reply)
      yield { type: 'done', messageId: saved.id }
    } finally {
      // Stopped by the student or failed midway: keep what was written so far.
      if (!finished && reply.trim()) {
        await this.repo.addMessage(id, 'MODEL', `${reply.trim()} (interrupted)`)
      }
    }
  }
}
