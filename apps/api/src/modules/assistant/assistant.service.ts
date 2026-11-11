import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import type { Content } from '@google/genai'
import { AssistantRepository } from './assistant.repository'
import { GeminiAgentService, type AgentEvent } from './gemini-agent.service'
import { assistantSystemPrompt } from './assistant.prompt'

export const DAILY_MESSAGE_LIMIT = 50
/** How many messages of a conversation Gemini sees. Older ones stay on the page. */
const HISTORY_SIZE = 30
const DEFAULT_TITLE = 'New chat'
const TITLE_LENGTH = 60

export interface AssistantUser {
  id: string
  name: string
  isAnonymous?: boolean | null
  universityName?: string | null
}

export type AssistantStreamEvent = AgentEvent | { type: 'done'; messageId: string }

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
  ) {}

  /** The session user, plus the university name the system prompt mentions. */
  async userFromSession(user: {
    id: string
    name: string
    isAnonymous?: boolean | null
    universityId?: string | null
  }): Promise<AssistantUser> {
    return {
      id: user.id,
      name: user.name,
      isAnonymous: user.isAnonymous ?? false,
      universityName: user.universityId ? await this.repo.universityName(user.universityId) : null,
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

    const history: Content[] = (await this.repo.recentMessages(id, HISTORY_SIZE)).map(
      (m: { role: string; content: string }) => ({
        role: m.role === 'USER' ? 'user' : 'model',
        parts: [{ text: m.content }],
      }),
    )

    let reply = ''
    let finished = false
    try {
      for await (const event of this.agent.stream(history, assistantSystemPrompt(user), signal)) {
        if (event.type === 'text') reply += event.delta
        yield event
      }
      finished = true
      const saved = await this.repo.addMessage(id, 'MODEL', reply)
      yield { type: 'done', messageId: saved.id }
    } finally {
      // Stopped by the student or failed midway: keep what was written so far.
      if (!finished && reply.trim()) {
        await this.repo.addMessage(id, 'MODEL', `${reply.trim()} (interrupted)`)
      }
    }
  }
}
