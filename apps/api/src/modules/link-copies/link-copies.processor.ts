import { LinkCopyStatus } from '@/generated/prisma/enums'
import { Injectable, Logger } from '@nestjs/common'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import type { Job } from 'bullmq'
import { StorageService, sanitizeFilename } from '@/modules/storage/storage.service'
import { FilesService } from '@/modules/files/files.service'
import { safeFetch } from '@/modules/link-preview/safe-fetch'
import { LinkCopyReason, LinkFetchError } from '@/modules/link-preview/link-fetch-error'
import {
  LINK_COPY_CONCURRENCY,
  LINK_COPY_MAX_BYTES,
  LINK_COPY_QUEUE,
} from './link-copies.constants'
import { LinkCopiesRepository } from './link-copies.repository'
import { resolveLinkFileType } from './resolve-link-file-type'

// These are dedicated identity endpoints. Generic hosts with /login paths stay not_a_file,
// since pages often use those words in ordinary URLs.
const SIGN_IN_HOSTS = new Set([
  'accounts.google.com',
  'login.microsoftonline.com',
  'login.live.com',
  'appleid.apple.com',
  'login.yahoo.com',
])

@Processor(LINK_COPY_QUEUE, { concurrency: LINK_COPY_CONCURRENCY })
@Injectable()
export class LinkCopiesProcessor extends WorkerHost {
  private readonly logger = new Logger(LinkCopiesProcessor.name)
  constructor(
    private readonly repository: LinkCopiesRepository,
    private readonly storage: StorageService,
    private readonly files: FilesService,
  ) {
    super()
  }

  async process(job: Job<{ linkCopyId: string }>): Promise<void> {
    const id = job.data.linkCopyId
    let objectKey: string | undefined
    let attached: Awaited<ReturnType<LinkCopiesRepository['attach']>>
    try {
      const copy = await this.repository.findForJob(id)
      if (!copy || copy.status !== LinkCopyStatus.QUEUED) return
      if (!(await this.repository.markStarted(id)).count) return

      const response = await safeFetch(copy.url, {
        maxBytes: LINK_COPY_MAX_BYTES,
        timeoutMs: 30_000,
      })
      const chunks: Buffer[] = []
      for await (const part of response.body) chunks.push(Buffer.from(part))
      const buffer = Buffer.concat(chunks)
      const type = resolveLinkFileType(buffer, response.finalUrl, response.headers)
      if (!type) {
        const prefix = buffer.subarray(0, 512).toString('utf8').trimStart().toLowerCase()
        const isHtml =
          (response.headers['content-type'] ?? '').toLowerCase().includes('text/html') ||
          prefix.startsWith('<!doctype html') ||
          prefix.startsWith('<html')
        if (isHtml) {
          let host = ''
          try {
            host = new URL(response.finalUrl).hostname.toLowerCase()
          } catch {
            /* not a sign-in URL */
          }
          throw new LinkFetchError(
            SIGN_IN_HOSTS.has(host) ? LinkCopyReason.needs_sign_in : LinkCopyReason.not_a_file,
          )
        }
        throw new LinkFetchError(LinkCopyReason.not_a_file)
      }

      const filename = resolveFilename(response.headers, response.finalUrl, copy.id, type.extension)
      objectKey = `posts/${copy.requestedById}/link-${copy.id}.${type.extension}`
      await this.storage.putObject(objectKey, buffer, type.mimeType)
      attached = await this.repository.attach(copy.id, {
        key: objectKey,
        name: filename,
        size: buffer.length,
        mimeType: type.mimeType,
        copiedFromUrl: copy.url,
      })
      if (!attached) {
        await this.removeUnattachedObject(objectKey)
        return
      }
      objectKey = undefined
    } catch (error) {
      if (objectKey) await this.removeUnattachedObject(objectKey)
      const reason = error instanceof LinkFetchError ? error.reason : LinkCopyReason.unreachable
      const retryable =
        !(error instanceof LinkFetchError) ||
        reason === LinkCopyReason.unreachable ||
        reason === LinkCopyReason.timeout
      const finalAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1)
      if (retryable && !finalAttempt) throw error
      await this.repository.failQueued(id, reason)
      return
    }

    try {
      await this.files.afterAttach(attached.file, attached.post)
    } catch (error) {
      this.logger.error(
        `After-attach processing failed for link copy ${id}: ${(error as Error).message}`,
      )
    }
  }

  private async removeUnattachedObject(key: string) {
    try {
      await this.storage.deleteFile(key)
    } catch (error) {
      this.logger.error(`Could not delete ${key}: ${(error as Error).message}`)
    }
  }
}

function resolveFilename(
  headers: Record<string, string>,
  urlValue: string,
  id: string,
  extension: string,
): string {
  const disposition = headers['content-disposition'] ?? ''
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  const plain = disposition.match(/filename\s*=\s*"?([^";]+)"?/i)?.[1]
  let candidate = ''
  try {
    candidate = encoded ? decodeURIComponent(encoded.trim()) : (plain ?? '')
  } catch {
    candidate = ''
  }
  if (!candidate) {
    try {
      const segments = new URL(urlValue).pathname.split('/').filter(Boolean)
      candidate = decodeURIComponent(segments[segments.length - 1] ?? '')
    } catch {
      candidate = ''
    }
  }
  return candidate ? sanitizeFilename(candidate) : `link-${id}.${extension}`
}
