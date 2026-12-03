import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import type { Content } from '@google/genai'
import type { AssistantActionStatus, AssistantRole, Prisma } from '@/generated/prisma/client'
import { universityScope } from '@/common/university-scope'
import { AgentToolsService, type ToolOutcome } from '@/modules/agent-tools/agent-tools.service'
import { AuditService } from '@/modules/audit/audit.service'
import type { AuditActionValue } from '@/modules/audit/audit.actions'
import type { ToolContext } from '@/modules/agent-tools/agent-tool.types'
import { AssistantRepository } from './assistant.repository'
import { GeminiAgentService, type AgentEvent, type AgentToolset } from './gemini-agent.service'
import { assistantSystemPrompt, type PageContext } from './assistant.prompt'

export const DAILY_MESSAGE_LIMIT = 50
/** The confirm button of an action saved before each card said what its button does. */
const DEFAULT_CONFIRM_LABEL = 'Do it'
/** How many messages of a conversation Gemini sees. Older ones stay on the page. */
const HISTORY_SIZE = 30
const DEFAULT_TITLE = 'New chat'
const TITLE_LENGTH = 60
/** Tries at saving a done action's result before it is left RUNNING (unknown). */
const RESULT_SAVE_TRIES = 3
const timedOut = (): ToolOutcome => ({ result: { error: TOOL_TIMED_OUT }, sources: [] })

/**
 * How long one function may take before Noto answers without it. The slow ones call the Gemini
 * proxy, which stalls at random for a minute or more, and a reply should not hang on that.
 */
export const TOOL_TIMEOUT_MS = 45_000
const TOOL_TIMED_OUT =
  'That took too long and was stopped. Tell the student it timed out and to try again in a moment.'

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
  id?: string
  role: AssistantRole
  content: string
  parts?: unknown
  createdAt?: Date
}

interface Decision {
  id: string
  summary: string
  status: AssistantActionStatus
  result: unknown
}

/**
 * One line per action Gemini should know about: those the student decided since the last reply,
 * and those not finished (a card still waiting, or an outcome still unknown).
 */
function decisionNote(decisions: Decision[]) {
  const lines = decisions.map((d) => {
    if (d.status === 'PENDING')
      return `- ${d.summary}: waiting for the student to answer its card. Not done.`
    if (d.status === 'CONFIRMED') return `- ${d.summary}: confirmed by the student and done.`
    if (d.status === 'CANCELLED')
      return `- ${d.summary}: cancelled by the student. Nothing changed.`
    if (d.status === 'RUNNING')
      // Running, or the server stopped midway: Unishare can't tell which without risking a
      // second write, so the outcome is reported as unknown.
      return `- ${d.summary}: confirmed by the student; whether it went through is not known yet. Don't say it is done or that it failed.`
    const failure = d.result as { error?: string; uncertain?: boolean } | null
    // Stopped by an unexpected error, possibly after the write: as unknown as RUNNING.
    if (failure?.uncertain)
      return `- ${d.summary}: confirmed by the student, then something went wrong; whether it went through is not known. Don't say it is done or that it failed.`
    return `- ${d.summary}: confirmed, but it failed (${failure?.error ?? 'unknown error'}).`
  })
  return `[Unishare update, not written by the student. Actions in this chat:\n${lines.join('\n')}]`
}

/** A saved message as Gemini history: a reply with function calls replays all of them. */
function toContents(message: SavedMessage): Content[] {
  if (message.role === 'USER') return [{ role: 'user', parts: [{ text: message.content }] }]
  // Gemini refuses a turn with no parts, so any saved that way are left out.
  const saved = Array.isArray(message.parts)
    ? (message.parts as Content[]).filter((c) => (c.parts?.length ?? 0) > 0)
    : []
  if (saved.length > 0) return saved
  return [{ role: 'model', parts: [{ text: message.content }] }]
}

/**
 * The window of recent messages can open partway through a reply. Gemini wants the history to
 * start with the student's own words, so anything before the first one is dropped.
 */
function fromFirstQuestion(history: Content[]): Content[] {
  const start = history.findIndex(
    (c) => c.role === 'user' && (c.parts ?? []).some((part) => typeof part.text === 'string'),
  )
  return start === -1 ? [] : history.slice(start)
}

/**
 * The controls a saved reply pointed at (US-44), read from point_at's successful responses
 * (`{ result: { pointed } }`). A call cut off by the step limit got an error back and was never
 * shown, so it isn't brought back.
 */
function pointedAt(parts: unknown): string[] {
  if (!Array.isArray(parts)) return []
  return (parts as Content[]).flatMap((content) =>
    (content.parts ?? []).flatMap((part) => {
      const response = part.functionResponse
      if (response?.name !== 'point_at') return []
      const pointed = (response.response as { result?: { pointed?: unknown } } | undefined)?.result
        ?.pointed
      return typeof pointed === 'string' ? [pointed] : []
    }),
  )
}

function startOfTodayUtc(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
}

/**
 * A conversation title from the first message: trimmed, cut at a word to 60 characters. It is cut
 * by whole characters, so an emoji is never split in half.
 */
function titleFrom(text: string) {
  const clean = text.trim().replace(/\s+/g, ' ')
  if (clean.length <= TITLE_LENGTH) return clean
  let cut = ''
  for (const char of clean) {
    if (cut.length + char.length > TITLE_LENGTH - 1) break
    cut += char
  }
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`
}

@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name)
  constructor(
    private readonly repo: AssistantRepository,
    private readonly agent: GeminiAgentService,
    private readonly tools: AgentToolsService,
    private readonly audit: AuditService,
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

  private contextFor(user: AssistantUser): ToolContext {
    return {
      user: {
        id: user.id,
        role: user.role,
        departmentId: user.departmentId,
        enrollmentYear: user.enrollmentYear,
      },
      scope: universityScope({ role: user.role, universityId: user.universityId }),
    }
  }

  /**
   * The tools, bound to the student and this conversation. Read tools run at once in the
   * student's scope; a write only becomes a pending action that the student has to confirm.
   */
  private toolsetFor(user: AssistantUser, conversationId: string): AgentToolset {
    const ctx = this.contextFor(user)
    return {
      declarations: this.tools.geminiDeclarations(),
      run: (name, args) =>
        this.withDeadline(name, (isLate) =>
          this.tools.isWrite(name)
            ? this.proposeAction(ctx, conversationId, user.id, name, args, isLate).catch(
                (err: unknown): ToolOutcome => {
                  // Like a read that fails: Gemini hears it didn't work, and the reply goes on.
                  this.logger.warn(`Assistant proposal ${name} failed: ${String(err)}`)
                  return { result: { error: 'That did not work. Try again later.' }, sources: [] }
                },
              )
            : this.runRead(ctx, conversationId, name, args, isLate),
        ),
      label: (name, args) => this.tools.labelFor(name, args),
    }
  }

  /**
   * A read function, and the surface it drew. Past the deadline Gemini was told it timed out, so
   * a surface that arrives or is saved after that was never shown and must not be kept: it would
   * turn up under a later reply.
   */
  private async runRead(
    ctx: ToolContext,
    conversationId: string,
    name: string,
    args: unknown,
    isLate: () => boolean,
  ): Promise<ToolOutcome> {
    const outcome = await this.tools.runForAssistant(ctx, name, args)
    if (isLate()) return outcome
    const saved = await this.saveSurface(conversationId, name, outcome)
    // The save itself can run past the deadline, which a check before it does not cover.
    const savedId = saved.surface?.id
    if (savedId && isLate()) {
      await this.repo
        .deleteSurface(savedId)
        .catch((err: unknown) =>
          this.logger.warn(`Late surface ${savedId} from ${name} not removed: ${String(err)}`),
        )
    }
    return saved
  }

  /**
   * Runs a function with a time limit, and logs how long it took. Past the limit Gemini is told it
   * timed out and the reply goes on; the work is not cancelled, but `isLate` tells it nobody is
   * waiting any more.
   */
  private async withDeadline(
    name: string,
    work: (isLate: () => boolean) => Promise<ToolOutcome>,
  ): Promise<ToolOutcome> {
    const started = Date.now()
    let late = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const deadline = new Promise<ToolOutcome>((resolve) => {
      timer = setTimeout(() => {
        late = true
        resolve(timedOut())
      }, TOOL_TIMEOUT_MS)
    })
    try {
      const outcome = await Promise.race([work(() => late), deadline])
      const took = Date.now() - started
      if (late) this.logger.warn(`Assistant tool ${name} stopped waiting after ${took} ms`)
      else this.logger.log(`Assistant tool ${name} took ${took} ms`)
      return outcome
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * Saves a surface a tool drew, so it can be drawn again when the chat is reopened, and gives it
   * its id. If it can't be saved, Gemini hears that nothing was shown rather than describing
   * something the student can't see.
   */
  private async saveSurface(
    conversationId: string,
    name: string,
    outcome: ToolOutcome,
  ): Promise<ToolOutcome> {
    if (!outcome.surface) return outcome
    const { kind, messages, answers } = outcome.surface
    try {
      const saved = await this.repo.createSurface({ conversationId, kind, messages, answers })
      return { ...outcome, surface: { kind, messages, answers, id: saved.id } }
    } catch (err) {
      this.logger.warn(`Assistant surface from ${name} not saved: ${String(err)}`)
      return {
        result: { error: 'That could not be shown. Answer in words instead.' },
        sources: outcome.sources,
      }
    }
  }

  private async proposeAction(
    ctx: ToolContext,
    conversationId: string,
    ownerId: string,
    name: string,
    args: unknown,
    isLate: () => boolean = () => false,
  ): Promise<ToolOutcome> {
    const proposal = await this.tools.proposeWrite(ctx, name, args)
    if (!proposal.ok) return { result: { error: proposal.error }, sources: [] }
    // Gemini was already told this timed out, and the page was never sent the card.
    if (isLate()) return timedOut()

    // One card at a time for the same thing. A student who changes their mind about a comment
    // would otherwise get a second card beside the first, and confirming both would post twice.
    // The words can be edited on the card that is already there.
    const waiting = await this.repo.findPendingAction(
      conversationId,
      proposal.tool,
      proposal.targetId,
    )
    if (waiting) {
      // Only a card with words on it can be edited; a reaction or a save can only be answered.
      const canEdit = this.tools.editableFor(proposal.tool, proposal.args).length > 0
      return {
        result: {
          status: 'already_waiting',
          actionId: waiting.id,
          summary: waiting.summary,
          note:
            'The student already has a card waiting for this, so nothing new was made. ' +
            (canEdit
              ? 'Tell them they can edit the words on that card, or press Not now on it and ask again.'
              : 'Tell them to answer that card, or press Not now on it and ask again.'),
        },
        sources: [],
      }
    }

    const action = await this.repo.createAction({
      conversationId,
      ownerId,
      tool: proposal.tool,
      args: proposal.args,
      summary: proposal.summary,
      confirmLabel: proposal.confirmLabel,
      targetType: proposal.targetType,
      targetId: proposal.targetId,
    })
    // The deadline passed while the card was being saved: nobody saw it, and a waiting card nobody
    // saw would block the next proposal. Cancel it so it never shows.
    if (isLate()) {
      await this.repo
        .claimAction(action.id, 'CANCELLED')
        .catch((err: unknown) =>
          this.logger.warn(`Late card ${action.id} not cancelled: ${String(err)}`),
        )
      return timedOut()
    }
    return {
      result: {
        status: 'pending_confirmation',
        actionId: action.id,
        summary: proposal.summary,
        note: 'Nothing has changed yet. The student sees a card to confirm or cancel this.',
      },
      sources: [],
      action: {
        id: action.id,
        summary: proposal.summary,
        confirmLabel: proposal.confirmLabel,
        confirmIcon: this.tools.iconFor(proposal.tool, proposal.args),
        editable: this.tools.editableFor(proposal.tool, proposal.args),
      },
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

  private async remaining(user: AssistantUser) {
    const sent = await this.repo.usedToday(user.id, startOfTodayUtc())
    return Math.max(0, DAILY_MESSAGE_LIMIT - sent)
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
    const messages = await this.repo.listMessages(id)
    return messages.map(({ parts, ...message }) => ({ ...message, pointedAt: pointedAt(parts) }))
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
    const today = startOfTodayUtc()
    if (!(await this.repo.reserveMessage(user.id, today, DAILY_MESSAGE_LIMIT))) {
      throw new HttpException(
        `You've reached today's limit of ${DAILY_MESSAGE_LIMIT} messages. Try again tomorrow.`,
        HttpStatus.TOO_MANY_REQUESTS,
      )
    }

    let question: { id: string; createdAt: Date }
    try {
      question = await this.repo.addMessage(id, 'USER', text)
    } catch (err) {
      await this.repo.releaseMessage(user.id, today)
      throw err
    }
    let reply = ''
    let turns: Content[] | undefined
    // Gemini has finished answering; the reply may not be saved yet.
    let streamed = false
    // The reply is saved and the send is over.
    let finished = false
    // A card or a surface was shown, so the question stays: it belongs to that question.
    let proposed = false
    // A lookup ran: Gemini calls and reads were spent, so the day's message stays used.
    let lookedUp = false
    // Everything after the question is saved is covered, so a failure at any point gives the
    // question and today's message back instead of leaving a question nobody answered.
    try {
      if (conversation.title === DEFAULT_TITLE)
        await this.repo.nameIfUntitled(id, titleFrom(text), DEFAULT_TITLE)

      // A question from another tab saved in the same millisecond is not this one's history.
      const recent: SavedMessage[] = (
        await this.repo.recentMessages(id, HISTORY_SIZE, question.createdAt)
      ).filter(
        (m) =>
          !(
            m.role === 'USER' &&
            m.id !== question.id &&
            m.createdAt?.getTime() === question.createdAt.getTime()
          ),
      )
      const history: Content[] = fromFirstQuestion(recent.flatMap((m) => toContents(m)))

      // Tell Gemini what the student confirmed or cancelled since it last heard from them. A card
      // can be decided while its reply is still streaming, so this counts from the question that
      // reply answered, not from when the reply was saved.
      const newestFirst = [...recent].reverse()
      const lastReply = newestFirst.findIndex((m) => m.role === 'MODEL')
      const askedAt =
        lastReply === -1
          ? undefined
          : newestFirst.slice(lastReply + 1).find((m) => m.role === 'USER')?.createdAt
      const since = askedAt ?? newestFirst[lastReply]?.createdAt
      if (lastReply !== -1 && since) {
        // Cards still waiting and actions whose outcome is unknown are reported on every turn, not
        // only the one after they changed, or Gemini loses track of them and guesses.
        const [recentDecisions, unfinished] = await Promise.all([
          this.repo.decidedActionsSince(id, since),
          this.repo.unfinishedActions(id),
        ])
        const decisions = [
          ...recentDecisions,
          ...unfinished.filter((u) => !recentDecisions.some((d) => d.id === u.id)),
        ]
        const last = history[history.length - 1]
        if (decisions.length > 0 && last?.role === 'user') {
          last.parts = [...(last.parts ?? []), { text: decisionNote(decisions) }]
        }
      }

      const events = this.agent.stream(
        history,
        assistantSystemPrompt(user, context),
        signal,
        this.toolsetFor(user, id),
      )
      for await (const event of events) {
        if (event.type === 'turns') {
          turns = event.contents
          continue
        }
        if (event.type === 'text') reply += event.delta
        if (event.type === 'action' || event.type === 'surface') proposed = true
        if (event.type === 'tool_call') lookedUp = true
        yield event
      }
      streamed = true
      const save = () =>
        turns
          ? this.repo.addMessage(id, 'MODEL', reply, turns as unknown as Prisma.InputJsonValue)
          : this.repo.addMessage(id, 'MODEL', reply)
      // One more try with the reply already in hand, rather than asking Gemini again.
      const saved = await save().catch((err: unknown) => {
        this.logger.warn(`Assistant reply in ${id} not saved, trying again: ${String(err)}`)
        return save()
      })
      finished = true
      yield { type: 'done', messageId: saved.id }
    } finally {
      if (!finished)
        await this.cleanUpUnfinished(id, question.id, user.id, today, {
          reply,
          streamed,
          proposed,
          spent: lookedUp || Boolean(signal?.aborted),
        })
    }
  }

  /**
   * A send that ended without its reply saved. Words Gemini wrote before it stopped are kept,
   * marked as interrupted (a finished reply was already tried twice). With no words saved and no
   * card shown, the question is taken back so the history doesn't have two questions in a row. The
   * day's message is given back too, unless the send already cost something: a lookup ran, or the
   * student stopped it after Gemini started. Failures here are logged, so the original error is
   * the one the student hears about.
   */
  private async cleanUpUnfinished(
    conversationId: string,
    questionId: string,
    userId: string,
    day: Date,
    send: { reply: string; streamed: boolean; proposed: boolean; spent: boolean },
  ) {
    let kept = send.proposed
    // A card shows under the reply saved after it, so a turn that showed one needs its own row
    // even with no words, or after a reload the card would sit under the next turn's reply.
    if (!send.streamed && (send.reply.trim() || send.proposed)) {
      try {
        const words = send.reply.trim()
        await this.repo.addMessage(
          conversationId,
          'MODEL',
          words ? `${words} (interrupted)` : '(interrupted)',
        )
        kept = true
      } catch (err) {
        this.logger.error(`Interrupted reply in ${conversationId} not saved: ${String(err)}`)
      }
    }
    if (kept) return
    try {
      if (send.spent) await this.repo.deleteMessage(questionId)
      else await this.repo.withdrawQuestion(questionId, userId, day)
    } catch (err) {
      this.logger.error(`Question ${questionId} not taken back: ${String(err)}`)
    }
  }

  async listSurfaces(conversationId: string, user: AssistantUser) {
    this.assertStudent(user)
    await this.ownConversation(conversationId, user)
    return this.repo.listSurfaces(conversationId)
  }

  async listActions(conversationId: string, user: AssistantUser) {
    this.assertStudent(user)
    await this.ownConversation(conversationId, user)
    const actions = await this.repo.listActions(conversationId)
    // The arguments stay on the server; a waiting card gets the fields it may change.
    return actions.map(({ args, confirmLabel, ...action }) => ({
      ...action,
      confirmLabel: confirmLabel ?? DEFAULT_CONFIRM_LABEL,
      confirmIcon: this.tools.iconFor(action.tool, args) ?? null,
      editable: action.status === 'PENDING' ? this.tools.editableFor(action.tool, args) : [],
    }))
  }

  private async ownAction(id: string, user: AssistantUser) {
    const action = await this.repo.findAction(id, user.id)
    if (!action) throw new NotFoundException('Action not found')
    return action
  }

  /**
   * The student's Confirm click: runs the saved arguments, with any changes they made on the
   * card, once, through the normal services with a fresh scope, and records it in the audit log.
   * The action is RUNNING while the write runs and CONFIRMED only once it has finished. One left
   * RUNNING (the server stopped midway, or its result could not be saved) is never run again:
   * its write may have happened.
   */
  async confirmAction(id: string, user: AssistantUser, edits?: Record<string, unknown>) {
    this.assertStudent(user)
    const saved = await this.ownAction(id, user)
    const ctx = this.contextFor(user)
    // The student changed the card: the new words are checked and described again like a fresh
    // proposal (which re-checks the target is visible), and saved with the claim.
    const edited =
      edits && Object.keys(edits).length > 0
        ? await this.describeEdits(ctx, saved, edits)
        : undefined
    if (!(await this.repo.claimAction(id, 'RUNNING', edited))) {
      throw new ConflictException('This action was already decided')
    }
    const action = edited ? { ...saved, ...edited } : saved

    let result: unknown
    try {
      result = await this.tools.runConfirmed(ctx, action.tool, action.args)
    } catch (err) {
      // A refusal from the service says why (not found, forbidden), and nothing was saved. Anything
      // else may have come after a save (a comment, then its mention lookup failing), so the
      // student is told to check rather than that nothing changed.
      const error =
        err instanceof HttpException
          ? err.message
          : 'Something went wrong, and it may have gone through. Check before trying again.'
      if (!(err instanceof HttpException)) {
        this.logger.warn(`Assistant action ${id} failed: ${String(err)}`)
      }
      // `uncertain` keeps the difference for later turns: a refusal failed, this may not have.
      await this.repo.finishAction(id, 'FAILED', {
        error,
        ...(!(err instanceof HttpException) && { uncertain: true }),
      })
      return { id, status: 'FAILED' as const, error }
    }

    // The change is made. Bookkeeping that fails now must not report it as failed, and the
    // audit entry does not depend on the result being saved.
    await this.saveResult(id, action, result ?? null)
    try {
      this.audit.record({
        action: `assistant.${action.tool}` as AuditActionValue,
        actorId: user.id,
        targetType: action.targetType,
        targetId: action.targetId,
        metadata: {
          via: 'assistant',
          actionId: id,
          args: action.args as Prisma.InputJsonValue,
          ...(edited && { editedOnCard: true }),
        },
      })
    } catch (err) {
      this.logger.error(`Assistant action ${id} ran but was not audited: ${String(err)}`)
    }
    return { id, status: 'CONFIRMED' as const, result: result ?? null }
  }

  /** A waiting action with the student's edits, checked and described, or a 400 saying why not. */
  private async describeEdits(
    ctx: ToolContext,
    action: { tool: string; args: unknown; targetId: string },
    edits: Record<string, unknown>,
  ) {
    const args = this.tools.withEdits(action.tool, action.args, edits)
    const proposal = await this.tools.proposeWrite(ctx, action.tool, args)
    if (!proposal.ok) throw new BadRequestException(proposal.error)
    // Describing again looks the target up afresh (a course by its code, say), and the action row
    // and the audit entry name the one that was proposed. If it now resolves elsewhere, running it
    // would post to a place the student never saw on the card.
    if (proposal.targetId !== action.targetId) {
      throw new ConflictException('This changed since Noto prepared it. Ask Noto again.')
    }
    return { args: proposal.args, summary: proposal.summary }
  }

  /**
   * Records a done action's result, trying a few times: an action left RUNNING is reported as
   * unknown forever. The write is never run again. If every try fails, the log says what the write
   * made, so the action can be fixed by hand.
   */
  private async saveResult(
    id: string,
    action: { targetType: string; targetId: string },
    result: unknown,
  ) {
    for (let attempt = 1; ; attempt++) {
      try {
        await this.repo.finishAction(id, 'CONFIRMED', result)
        return
      } catch (err) {
        if (attempt === RESULT_SAVE_TRIES) {
          const made = (result as { id?: unknown } | null)?.id
          this.logger.error(
            `Assistant action ${id} ran (made ${String(made ?? 'nothing with an id')} on ${action.targetType} ${action.targetId}) but its result was not saved; it stays RUNNING: ${String(err)}`,
          )
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 200 * attempt))
      }
    }
  }

  async cancelAction(id: string, user: AssistantUser) {
    this.assertStudent(user)
    await this.ownAction(id, user)
    if (!(await this.repo.claimAction(id, 'CANCELLED'))) {
      throw new ConflictException('This action was already decided')
    }
    return { id, status: 'CANCELLED' as const }
  }
}
