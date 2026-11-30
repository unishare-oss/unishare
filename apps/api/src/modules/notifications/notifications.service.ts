import { Injectable } from '@nestjs/common'
import { Observable } from 'rxjs'
import { NotificationType, PostStatus } from '@/generated/prisma/client'
import { NotificationsBus } from './notifications.bus'
import { NotificationsRepository } from './notifications.repository'

const EXAM_REMINDER_TIMEZONE = 'Asia/Bangkok'

@Injectable()
export class NotificationsService {
  constructor(
    private readonly notificationsRepository: NotificationsRepository,
    private readonly bus: NotificationsBus,
  ) {}

  /** This pod's live stream for one user, fed by notifications made on any pod. */
  streamForUser(userId: string): Observable<MessageEvent> {
    return this.bus.streamForUser(userId)
  }

  async notifyPostStatus(
    postId: string,
    authorId: string,
    status: PostStatus,
    postTitle?: string | null,
  ) {
    if (status !== PostStatus.APPROVED && status !== PostStatus.REJECTED) return

    const type =
      status === PostStatus.APPROVED
        ? NotificationType.POST_APPROVED
        : NotificationType.POST_REJECTED
    const title = postTitle ? `"${postTitle}"` : 'Your post'
    const message =
      status === PostStatus.APPROVED
        ? `${title} has been approved and is now visible to everyone.`
        : `${title} was not approved by a moderator.`

    const notification = await this.notificationsRepository.create({
      userId: authorId,
      type,
      message,
      postId,
    })
    this.bus.publish(authorId, notification)
  }

  async notifyRequestSuggestion(
    requestId: string,
    requestAuthorId: string,
    suggesterId: string,
    suggesterName?: string,
    requestTitle?: string,
  ) {
    if (requestAuthorId === suggesterId) return

    const who = suggesterName ?? 'Someone'
    const title = requestTitle ? `"${requestTitle}"` : 'your request'
    const notification = await this.notificationsRepository.create({
      userId: requestAuthorId,
      type: NotificationType.REQUEST_SUGGESTION_ADDED,
      message: `${who} suggested a post to fulfill ${title}.`,
      requestId,
    })
    this.bus.publish(requestAuthorId, notification)
  }

  async notifyRequestFulfilled(
    requestId: string,
    suggesterUserId: string,
    requestAuthorId: string,
    requestTitle?: string,
  ) {
    if (suggesterUserId === requestAuthorId) return

    const title = requestTitle ? `"${requestTitle}"` : 'A request'
    const notification = await this.notificationsRepository.create({
      userId: suggesterUserId,
      type: NotificationType.REQUEST_FULFILLED,
      message: `${title} was fulfilled using your suggested post!`,
      requestId,
    })
    this.bus.publish(suggesterUserId, notification)
  }

  async notifyComment(
    postId: string,
    postAuthorId: string,
    commenterId: string,
    postTitle?: string | null,
    commenterName?: string,
    exceptUserIds: string[] = [],
  ) {
    if (postAuthorId === commenterId) return
    if (exceptUserIds.includes(postAuthorId)) return

    const who = commenterName ?? 'Someone'
    const title = postTitle ? `"${postTitle}"` : 'your post'
    const notification = await this.notificationsRepository.create({
      userId: postAuthorId,
      type: NotificationType.COMMENT_ADDED,
      message: `${who} commented on ${title}.`,
      postId,
    })
    this.bus.publish(postAuthorId, notification)
  }

  async notifyMentions(args: {
    postId: string
    commentId: string
    actorName: string
    postTitle?: string | null
    recipientIds: string[]
  }) {
    const { postId, commentId, actorName, postTitle, recipientIds } = args
    if (recipientIds.length === 0) return

    const title = postTitle ? `"${postTitle}"` : 'a post'
    const message = `${actorName} mentioned you in a comment on ${title}.`
    const notifications = await this.notificationsRepository.createMentions(
      recipientIds.map((userId) => ({
        userId,
        type: NotificationType.MENTION,
        message,
        postId,
        commentId,
      })),
    )
    for (const notification of notifications) {
      this.bus.publish(notification.userId, notification)
    }
  }

  async notifyFollowersNewPost(
    postId: string,
    authorName: string,
    postTitle: string | null | undefined,
    followerIds: string[],
  ) {
    if (followerIds.length === 0) return
    const title = postTitle ? `"${postTitle}"` : 'a new post'
    await Promise.all(
      followerIds.map(async (userId) => {
        const notification = await this.notificationsRepository.create({
          userId,
          type: NotificationType.NEW_POST_FROM_FOLLOWED,
          message: `${authorName} posted ${title}.`,
          postId,
        })
        this.bus.publish(userId, notification)
      }),
    )
  }

  async notifyChatMessage(
    chatRoomId: string,
    senderName: string,
    roomName: string | null,
    isDm: boolean,
    recipientIds: string[],
  ) {
    if (recipientIds.length === 0) return

    const message = isDm
      ? `${senderName} sent you a message`
      : `${senderName} sent a message in ${roomName ?? 'a group'}`

    await Promise.all(
      recipientIds.map(async (userId) => {
        const notification = await this.notificationsRepository.create({
          userId,
          type: NotificationType.CHAT_MESSAGE,
          message,
          chatRoomId,
        })
        this.bus.publish(userId, notification)
      }),
    )
  }

  async notifyExamReminder(
    examId: string,
    courseCode: string,
    examTitle: string,
    startsAt: Date,
    recipientIds: string[],
  ) {
    if (recipientIds.length === 0) return

    const message = `${courseCode} ${examTitle} is coming up on ${startsAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: EXAM_REMINDER_TIMEZONE })}.`

    await this.notifyExamStudents(examId, message, recipientIds)
  }

  /** The reminder close to the day, with the exact day and time so it reads right whenever it lands. */
  async notifyExamFinalReminder(
    examId: string,
    courseCode: string,
    examTitle: string,
    startsAt: Date,
    recipientIds: string[],
  ) {
    if (recipientIds.length === 0) return

    const day = startsAt.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: EXAM_REMINDER_TIMEZONE,
    })
    const time = startsAt.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: EXAM_REMINDER_TIMEZONE,
    })
    const message = `${courseCode} ${examTitle} is on ${day} at ${time}. Good luck!`

    await this.notifyExamStudents(examId, message, recipientIds)
  }

  /**
   * One insert per batch rather than one per student: a large course would otherwise open
   * hundreds of database writes at once.
   */
  private async notifyExamStudents(examId: string, message: string, recipientIds: string[]) {
    const notifications = await this.notificationsRepository.createMany(
      recipientIds.map((userId) => ({
        userId,
        type: NotificationType.EXAM_REMINDER,
        message,
        examId,
      })),
    )
    for (const notification of notifications) {
      this.bus.publish(notification.userId, notification)
    }
  }

  findByUser(userId: string) {
    return this.notificationsRepository.findByUser(userId)
  }

  async markOneRead(id: string, userId: string) {
    await this.notificationsRepository.markOneRead(id, userId)
  }

  async markAllRead(userId: string) {
    await this.notificationsRepository.markAllRead(userId)
  }

  countUnread(userId: string) {
    return this.notificationsRepository.countUnread(userId)
  }
}
