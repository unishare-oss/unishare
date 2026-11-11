import { Injectable } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import type { AssistantRole, Prisma } from '@/generated/prisma/client'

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
      select: { role: true, content: true, parts: true },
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
}
