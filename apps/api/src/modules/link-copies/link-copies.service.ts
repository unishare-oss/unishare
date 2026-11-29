import { Injectable, Logger } from '@nestjs/common'
import { OnEvent } from '@nestjs/event-emitter'
import { InjectQueue } from '@nestjs/bullmq'
import { Queue } from 'bullmq'
import { ConfigService } from '@nestjs/config'
import type { Prisma } from '@/generated/prisma/client'
import { FileReleaseService } from '@/modules/files/file-release.service'
import { LinkCopyStatus } from '@/generated/prisma/enums'
import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import { LinkCopiesRepository } from './link-copies.repository'
import { extractFileCandidates } from './link-candidate-extractor'
import { LinkCopyBucketUsageService } from './link-copy-bucket-usage.service'
import {
  LINK_COPY_DAILY_MAX_ATTEMPTS,
  LINK_COPY_DAILY_MAX_BYTES,
  LINK_COPY_MAX_CANDIDATES,
  LINK_COPY_MAX_WAITING,
  LINK_COPY_QUEUE,
  LINK_COPY_STUDENT_MAX_ATTEMPTS,
  LINK_COPY_STUDENT_MAX_BYTES,
  LINK_COPY_STUDENT_WINDOW_MS,
  POST_CREATED_LINK_COPY_EVENT,
  POST_UPDATED_LINK_COPY_EVENT,
} from './link-copies.constants'
import type { LinkCopyRequest, LinkCopySource } from './link-copy-request'

@Injectable()
export class LinkCopiesService {
  private readonly logger = new Logger(LinkCopiesService.name)
  private readonly candidateHosts: Parameters<typeof extractFileCandidates>[1]

  constructor(
    private readonly repository: LinkCopiesRepository,
    config: ConfigService,
    @InjectQueue(LINK_COPY_QUEUE) private readonly queue: Queue,
    private readonly bucketUsage: LinkCopyBucketUsageService,
    private readonly fileRelease: FileReleaseService,
  ) {
    this.candidateHosts = {
      appHosts: [config.get<string>('FRONTEND_URL', '')],
      storageHosts: [config.get<string>('STORAGE_PUBLIC_URL', '')],
    }
  }

  requestFor(post: LinkCopyRequest) {
    return this.requestCandidates(post, this.candidates(post))
  }

  async syncOnEdit(
    post: Pick<LinkCopyRequest, 'id' | 'authorId'>,
    before: LinkCopySource,
    after: LinkCopySource,
  ) {
    const previous = new Set(this.candidates(before, Infinity))
    const current = new Set(this.candidates(after, Infinity))
    const added = [...current].filter((url) => !previous.has(url))
    const removed = [...previous].filter((url) => !current.has(url))

    try {
      if (removed.length) await this.removeCopies(post.id, removed)
    } finally {
      await this.requestCandidates(post, added)
    }
  }

  private async removeCopies(postId: string, urls: string[]) {
    for (const { id } of await this.repository.findForUrls(postId, urls)) {
      await this.repository.cancelIfQueued(id)
      const copy = await this.repository.findAttachment(id)
      if (copy?.fileId) await this.fileRelease.releaseFile(copy.fileId)
    }
  }

  private candidates(source: LinkCopySource, limit?: number) {
    return extractFileCandidates(source, this.candidateHosts, limit)
  }

  private async requestCandidates(post: Pick<LinkCopyRequest, 'id' | 'authorId'>, urls: string[]) {
    if (!urls.length) return []

    const bucketAllowsCopy = await this.bucketUsage.allowsCopy()
    const waiting = bucketAllowsCopy ? await this.queue.getWaitingCount() : 0
    const copies = await this.repository.withAdmissionLock(async (tx) => {
      const remaining = LINK_COPY_MAX_CANDIDATES - (await this.repository.countForPost(tx, post.id))
      if (remaining <= 0) return []
      const candidates = (await this.repository.newUrls(tx, post.id, urls)).slice(0, remaining)
      if (!candidates.length) return []
      // Use the same timestamp for the allowance windows and rows, even after waiting on a lock.
      const requestedAt = new Date()
      const available =
        bucketAllowsCopy && waiting < LINK_COPY_MAX_WAITING
          ? await this.availableSlots(tx, post.authorId, requestedAt, waiting)
          : 0
      return this.repository.createForPost(tx, post, candidates, available, requestedAt)
    })

    for (const copy of copies) {
      if (copy.status !== LinkCopyStatus.QUEUED) continue
      try {
        await this.queue.add(
          'copy',
          { linkCopyId: copy.id },
          { jobId: copy.id, attempts: 3, backoff: { type: 'exponential', delay: 1000 } },
        )
      } catch (error) {
        this.logger.error(`Could not enqueue link copy ${copy.id}: ${(error as Error).message}`)
        await this.repository.failQueued(copy.id, LinkCopyReason.unreachable)
      }
    }
    return copies
  }

  private async availableSlots(
    tx: Prisma.TransactionClient,
    authorId: string,
    requestedAt: Date,
    waiting: number,
  ): Promise<number> {
    const student = await this.repository.usageSince(
      tx,
      new Date(requestedAt.getTime() - LINK_COPY_STUDENT_WINDOW_MS),
      authorId,
    )
    const studentSlots = LINK_COPY_STUDENT_MAX_ATTEMPTS - student.count
    if (studentSlots <= 0 || student.bytes >= LINK_COPY_STUDENT_MAX_BYTES) return 0

    const midnight = new Date(requestedAt)
    midnight.setUTCHours(0, 0, 0, 0)
    const daily = await this.repository.usageSince(tx, midnight)
    const dailySlots = LINK_COPY_DAILY_MAX_ATTEMPTS - daily.count
    if (dailySlots <= 0 || daily.bytes >= LINK_COPY_DAILY_MAX_BYTES) return 0
    // Include admissions made after the BullMQ snapshot, even before their jobs are submitted.
    const unstarted = await this.repository.countUnstarted(tx)
    return Math.min(studentSlots, dailySlots, LINK_COPY_MAX_WAITING - Math.max(waiting, unstarted))
  }

  @OnEvent(POST_CREATED_LINK_COPY_EVENT)
  async requestForCreatedPost(post: LinkCopyRequest) {
    try {
      await this.requestFor(post)
    } catch (error) {
      this.logger.warn(`Link copy request failed for post ${post.id}: ${(error as Error).message}`)
    }
  }

  @OnEvent(POST_UPDATED_LINK_COPY_EVENT)
  async syncForUpdatedPost(
    post: Pick<LinkCopyRequest, 'id' | 'authorId'>,
    before: LinkCopySource,
    after: LinkCopySource,
  ) {
    try {
      await this.syncOnEdit(post, before, after)
    } catch (error) {
      this.logger.warn(`Link copy sync failed for post ${post.id}: ${(error as Error).message}`)
    }
  }
}
