import { Injectable } from '@nestjs/common'
import { NotificationType } from '@/generated/prisma/client'
import { PrismaService } from '@/prisma/prisma.service'

const CREATE_BATCH_SIZE = 1000

@Injectable()
export class NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: {
    userId: string
    type: NotificationType
    message: string
    postId?: string
    requestId?: string
    chatRoomId?: string
    examId?: string
  }) {
    return this.prisma.notification.create({ data })
  }

  /**
   * Saves many notifications and returns them. Split into batches so one insert stays well under
   * Postgres's limit of 65535 bound parameters.
   */
  async createMany(
    rows: {
      userId: string
      type: NotificationType
      message: string
      examId?: string
    }[],
  ) {
    const saved = []
    for (let i = 0; i < rows.length; i += CREATE_BATCH_SIZE) {
      saved.push(
        ...(await this.prisma.notification.createManyAndReturn({
          data: rows.slice(i, i + CREATE_BATCH_SIZE),
        })),
      )
    }
    return saved
  }

  createMentions(
    rows: {
      userId: string
      type: NotificationType
      message: string
      postId: string
      commentId: string
    }[],
  ) {
    return this.prisma.notification.createManyAndReturn({ data: rows, skipDuplicates: true })
  }

  findByUser(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        type: true,
        message: true,
        read: true,
        postId: true,
        requestId: true,
        chatRoomId: true,
        examId: true,
        commentId: true,
        createdAt: true,
      },
    })
  }

  countUnread(userId: string) {
    return this.prisma.notification.count({ where: { userId, read: false } })
  }

  markOneRead(id: string, userId: string) {
    return this.prisma.notification.updateMany({
      where: { id, userId, read: false },
      data: { read: true },
    })
  }

  markAllRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    })
  }
}
