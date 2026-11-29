import { Injectable, Logger } from '@nestjs/common'
import { OnEvent } from '@nestjs/event-emitter'
import { InjectQueue } from '@nestjs/bullmq'
import { Queue } from 'bullmq'
import { ConfigService } from '@nestjs/config'
import type { Prisma } from '@/generated/prisma/client'
import { LinkCopyStatus } from '@/generated/prisma/enums'
import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import { LinkCopiesRepository } from './link-copies.repository'
import { extractFileCandidates } from './link-candidate-extractor'
import { LinkCopyBucketUsageService } from './link-copy-bucket-usage.service'
import {
  LINK_COPY_DAILY_MAX_ATTEMPTS,
  LINK_COPY_DAILY_MAX_BYTES,
  LINK_COPY_MAX_WAITING,
  LINK_COPY_QUEUE,
  LINK_COPY_STUDENT_MAX_ATTEMPTS,
  LINK_COPY_STUDENT_MAX_BYTES,
  LINK_COPY_STUDENT_WINDOW_MS,
  POST_CREATED_LINK_COPY_EVENT,
} from './link-copies.constants'
import type { LinkCopyRequest } from './link-copy-request'

@Injectable()
export class LinkCopiesService {
  private readonly logger = new Logger(LinkCopiesService.name)
  constructor(
    private readonly repository: LinkCopiesRepository,
    private readonly config: ConfigService,
    @InjectQueue(LINK_COPY_QUEUE) private readonly queue: Queue,
    private readonly bucketUsage: LinkCopyBucketUsageService,
  ) {}

  async requestFor(post: LinkCopyRequest) {
    const urls = extractFileCandidates(post, {
      appHosts: [this.config.get<string>('FRONTEND_URL', '')],
      storageHosts: [this.config.get<string>('STORAGE_PUBLIC_URL', '')],
    })
    if (!urls.length) return []

    const bucketAllowsCopy = await this.bucketUsage.allowsCopy()
    const waiting = bucketAllowsCopy ? await this.queue.getWaitingCount() : 0
    const copies = await this.repository.withAdmissionLock(async (tx) => {
      const candidates = await this.repository.newUrls(tx, post.id, urls)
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
}
