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

  renameConversation(id: string, title: string) {
    return this.prisma.assistantConversation.update({
      where: { id },
      data: { title },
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
      select: MESSAGE_FIELDS,
    })
  }

  /** The newest `take` messages, oldest first. */
  async recentMessages(conversationId: string, take: number) {
    const rows = await this.prisma.assistantMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take,
      select: { role: true, content: true, parts: true, createdAt: true },
    })
    return rows.reverse()
  }

  countUserMessagesSince(ownerId: string, since: Date) {
    return this.prisma.assistantMessage.count({
      where: { role: 'USER', createdAt: { gte: since }, conversation: { ownerId } },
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
    const [message] = await this.prisma.$transaction([
      this.prisma.assistantMessage.create({
        data: { conversationId, role, content, ...(parts !== undefined && { parts }) },
        select: MESSAGE_FIELDS,
      }),
      this.prisma.assistantConversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
        select: { id: true },
      }),
    ])
    return message
  }

  /** Takes back a message that got no reply, so it does not count toward the daily limit. */
  async deleteMessage(id: string) {
    await this.prisma.assistantMessage.deleteMany({ where: { id } })
  }

  createAction(data: {
    conversationId: string
    ownerId: string
    tool: string
    args: Record<string, unknown>
    summary: string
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
   * through. False when it was no longer pending.
   */
  async claimAction(id: string, status: 'CONFIRMED' | 'CANCELLED') {
    const { count } = await this.prisma.assistantAction.updateMany({
      where: { id, status: 'PENDING' },
      data: { status, decidedAt: new Date() },
    })
    return count === 1
  }

  finishAction(id: string, status: AssistantActionStatus, result: unknown) {
    return this.prisma.assistantAction.update({
      where: { id },
      data: { status, result: result as Prisma.InputJsonValue },
      select: { id: true },
    })
  }

  /** Actions the student decided after `since`, oldest first. */
  decidedActionsSince(conversationId: string, since: Date) {
    return this.prisma.assistantAction.findMany({
      where: { conversationId, status: { not: 'PENDING' }, decidedAt: { gt: since } },
      orderBy: { decidedAt: 'asc' },
      select: { summary: true, status: true, result: true },
    })
  }

  listActions(conversationId: string) {
    return this.prisma.assistantAction.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        tool: true,
        summary: true,
        status: true,
        result: true,
        createdAt: true,
        decidedAt: true,
      },
    })
  }
}
