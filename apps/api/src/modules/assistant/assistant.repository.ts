import { Injectable } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import type { AssistantActionStatus, AssistantRole, Prisma } from '@/generated/prisma/client'

const CONVERSATION_FIELDS = {
  id: true,
  ownerId: true,
  title: true,
  createdAt: true,
  updatedAt: true,
}
const MESSAGE_FIELDS = { id: true, role: true, content: true, createdAt: true }
const HISTORY_FIELDS = { ...MESSAGE_FIELDS, parts: true }

@Injectable()
export class AssistantRepository {
  constructor(private readonly prisma: PrismaService) {}

  listConversations(ownerId: string) {
    return this.prisma.assistantConversation.findMany({
      where: { ownerId },
      orderBy: { updatedAt: 'desc' },
      select: CONVERSATION_FIELDS,
    })
  }

  createConversation(ownerId: string) {
    return this.prisma.assistantConversation.create({
      data: { ownerId },
      select: CONVERSATION_FIELDS,
    })
  }

  /** The conversation, or null when it doesn't exist or belongs to someone else. */
  findConversation(id: string, ownerId: string) {
    return this.prisma.assistantConversation.findFirst({
      where: { id, ownerId },
      select: CONVERSATION_FIELDS,
    })
  }

  /**
   * Names a conversation only while it still has the default title, in one statement, so a name
   * the student chose meanwhile is kept.
   */
  async nameIfUntitled(id: string, title: string, untitled: string) {
    await this.prisma.assistantConversation.updateMany({
      where: { id, title: untitled },
      data: { title },
    })
  }

  /**
   * Renames a conversation. `updatedAt` is passed back unchanged: the list is ordered by it, and a
   * new name is not new activity.
   */
  async renameConversation(id: string, title: string) {
    // Raw SQL so Prisma's @updatedAt is left alone: the list is ordered by last activity, and a
    // new name is not activity. Passing the old value back instead could undo a message saved
    // at the same moment.
    await this.prisma
      .$executeRaw`UPDATE "assistant_conversation" SET "title" = ${title} WHERE "id" = ${id}`
    return this.prisma.assistantConversation.findUniqueOrThrow({
      where: { id },
      select: CONVERSATION_FIELDS,
    })
  }

  deleteConversation(id: string) {
    return this.prisma.assistantConversation.delete({ where: { id }, select: { id: true } })
  }

  listMessages(conversationId: string) {
    return this.prisma.assistantMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      select: HISTORY_FIELDS,
    })
  }

  /**
   * The newest `take` messages up to `until`, oldest first. A reply reads up to its own question,
   * so a question sent from another tab a moment later is not taken as the one to answer.
   */
  async recentMessages(conversationId: string, take: number, until: Date) {
    const rows = await this.prisma.assistantMessage.findMany({
      where: { conversationId, createdAt: { lte: until } },
      orderBy: { createdAt: 'desc' },
      take,
      select: { id: true, role: true, content: true, parts: true, createdAt: true },
    })
    return rows.reverse()
  }

  /** Messages the student sent on `day`, deleted conversations included. */
  async usedToday(userId: string, day: Date) {
    const usage = await this.prisma.assistantUsage.findUnique({
      where: { userId_day: { userId, day } },
      select: { count: true },
    })
    return usage?.count ?? 0
  }

  /**
   * Takes one of the day's messages in a single statement, so two sends at once can't both get
   * the last one. False when the limit is already reached.
   */
  async reserveMessage(userId: string, day: Date, limit: number) {
    const rows = await this.prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "assistant_usage" ("userId", "day", "count")
      VALUES (${userId}, ${day.toISOString().slice(0, 10)}::date, 1)
      ON CONFLICT ("userId", "day")
      DO UPDATE SET "count" = "assistant_usage"."count" + 1
      WHERE "assistant_usage"."count" < ${limit}
      RETURNING "count"`
    return rows.length === 1
  }

  /** Gives back a message that got no reply. */
  async releaseMessage(userId: string, day: Date) {
    await this.prisma.assistantUsage.updateMany({
      where: { userId, day, count: { gt: 0 } },
      data: { count: { decrement: 1 } },
    })
  }

  /** What the tools and the prompt need to know about the student, read fresh. */
  profile(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        departmentId: true,
        enrollmentYear: true,
        universityId: true,
        university: { select: { name: true } },
      },
    })
  }

  /** Saves a message and moves its conversation to the top of the list. */
  async addMessage(
    conversationId: string,
    role: AssistantRole,
    content: string,
    parts?: Prisma.InputJsonValue,
  ) {
    // GREATEST in one statement: two saves can commit out of order, and the later activity must
    // win, so the chat never moves down the list.
    const [message] = await this.prisma.$transaction([
      this.prisma.assistantMessage.create({
        data: { conversationId, role, content, ...(parts !== undefined && { parts }) },
        select: MESSAGE_FIELDS,
      }),
      this.prisma
        .$executeRaw`UPDATE "assistant_conversation" SET "updatedAt" = GREATEST("updatedAt", ${new Date()}) WHERE "id" = ${conversationId}`,
    ])
    return message
  }

  /** Takes back a message that got no reply, so the history has no question without an answer. */
  async deleteMessage(id: string) {
    await this.prisma.assistantMessage.deleteMany({ where: { id } })
  }

  /**
   * Takes back a question nobody answered and gives its message back, in one transaction. The
   * message is given back only when this call deleted the question, so a retry after a commit
   * whose answer was lost doesn't give it back twice.
   */
  async withdrawQuestion(messageId: string, userId: string, day: Date) {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.assistantMessage.deleteMany({ where: { id: messageId } })
      if (count !== 1) return
      await tx.assistantUsage.updateMany({
        where: { userId, day, count: { gt: 0 } },
        data: { count: { decrement: 1 } },
      })
    })
  }

  /** An action of this kind on this target still waiting for the student, if there is one. */
  findPendingAction(conversationId: string, tool: string, targetId: string) {
    return this.prisma.assistantAction.findFirst({
      where: { conversationId, tool, targetId, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, summary: true },
    })
  }

  createAction(data: {
    conversationId: string
    ownerId: string
    tool: string
    args: Record<string, unknown>
    summary: string
    confirmLabel: string
    targetType: string
    targetId: string
  }) {
    return this.prisma.assistantAction.create({
      data: { ...data, args: data.args as Prisma.InputJsonValue },
      select: { id: true },
    })
  }

  /** The action, or null when it doesn't exist or belongs to someone else. */
  findAction(id: string, ownerId: string) {
    return this.prisma.assistantAction.findFirst({ where: { id, ownerId } })
  }

  /**
   * Moves a PENDING action to its decision in one statement, so two clicks can't both get
   * through. False when it was no longer pending. `edited` saves the student's changes from the
   * card in the same statement, so what runs is exactly what was claimed.
   */
  async claimAction(
    id: string,
    status: 'RUNNING' | 'CANCELLED',
    edited?: { args: Record<string, unknown>; summary: string },
  ) {
    const { count } = await this.prisma.assistantAction.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        status,
        decidedAt: new Date(),
        ...(edited && { args: edited.args as Prisma.InputJsonValue, summary: edited.summary }),
      },
    })
    return count === 1
  }

  finishAction(
    id: string,
    status: Extract<AssistantActionStatus, 'CONFIRMED' | 'FAILED'>,
    result: unknown,
  ) {
    return this.prisma.assistantAction.update({
      where: { id },
      // decidedAt moves to when it finished, so the next turn's note reports the outcome even
      // when the claim came before the reply that note counts from.
      data: { status, result: result as Prisma.InputJsonValue, decidedAt: new Date() },
      select: { id: true },
    })
  }

  /** Actions the student decided after `since`, oldest first. */
  decidedActionsSince(conversationId: string, since: Date) {
    return this.prisma.assistantAction.findMany({
      where: { conversationId, status: { not: 'PENDING' }, decidedAt: { gt: since } },
      orderBy: { decidedAt: 'asc' },
      select: { id: true, summary: true, status: true, result: true },
    })
  }

  /**
   * Actions not finished, however old: cards still waiting for the student, and confirmed ones
   * whose outcome is unknown.
   */
  unfinishedActions(conversationId: string) {
    return this.prisma.assistantAction.findMany({
      where: { conversationId, status: { in: ['PENDING', 'RUNNING'] } },
      orderBy: { decidedAt: 'asc' },
      select: { id: true, summary: true, status: true, result: true },
    })
  }

  createSurface(data: {
    conversationId: string
    kind: string
    messages: unknown[]
    answers?: unknown
  }) {
    return this.prisma.assistantSurface.create({
      data: {
        conversationId: data.conversationId,
        kind: data.kind,
        messages: data.messages as Prisma.InputJsonValue,
        ...(data.answers !== undefined && { answers: data.answers as Prisma.InputJsonValue }),
      },
      select: { id: true },
    })
  }

  /** Removes a surface. A no-op when it is already gone. */
  deleteSurface(id: string) {
    return this.prisma.assistantSurface.deleteMany({ where: { id } })
  }

  listSurfaces(conversationId: string) {
    return this.prisma.assistantSurface.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, kind: true, messages: true, answers: true, createdAt: true },
    })
  }

  listActions(conversationId: string) {
    return this.prisma.assistantAction.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        tool: true,
        args: true,
        summary: true,
        confirmLabel: true,
        status: true,
        result: true,
        createdAt: true,
        decidedAt: true,
      },
    })
  }
}
