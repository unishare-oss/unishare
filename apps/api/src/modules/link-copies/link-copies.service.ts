import { Injectable, Logger } from '@nestjs/common'
import { OnEvent } from '@nestjs/event-emitter'
import { InjectQueue } from '@nestjs/bullmq'
import { Queue } from 'bullmq'
import { ConfigService } from '@nestjs/config'
import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import { LinkCopiesRepository } from './link-copies.repository'
import { extractFileCandidates } from './link-candidate-extractor'
import { LINK_COPY_QUEUE, POST_CREATED_LINK_COPY_EVENT } from './link-copies.constants'
import type { LinkCopyRequest } from './link-copy-request'

@Injectable()
export class LinkCopiesService {
  private readonly logger = new Logger(LinkCopiesService.name)
  constructor(
    private readonly repository: LinkCopiesRepository,
    private readonly config: ConfigService,
    @InjectQueue(LINK_COPY_QUEUE) private readonly queue: Queue,
  ) {}

  async requestFor(post: LinkCopyRequest) {
    // US-106 adds caps at this seam; callers invoke after the post transaction commits.
    const urls = extractFileCandidates(post, {
      appHosts: [this.config.get<string>('FRONTEND_URL', '')],
      storageHosts: [this.config.get<string>('STORAGE_PUBLIC_URL', '')],
    })
    const copies = await this.repository.createForPost(post.id, post.authorId, urls)
    for (const copy of copies) {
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

  @OnEvent(POST_CREATED_LINK_COPY_EVENT)
  async requestForCreatedPost(post: LinkCopyRequest) {
    try {
      await this.requestFor(post)
    } catch (error) {
      this.logger.warn(`Link copy request failed for post ${post.id}: ${(error as Error).message}`)
    }
  }
}
