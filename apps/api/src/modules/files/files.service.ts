import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { UserRole } from '@/generated/prisma/client'
import { StorageService } from '@/modules/storage/storage.service'
import { PostsService } from '@/modules/posts/posts.service'
import { UniversityScope } from '@/common/university-scope'
import { AiSummaryService } from '@/modules/ai-summary/ai-summary.service'
import { IngestionService } from '@/modules/ai/ingestion/ingestion.service'
import { FilesRepository } from './files.repository'
import { FileReleaseService } from './file-release.service'
import { ConfirmFileUploadDto } from './dto/confirm-file-upload.dto'
import { PendingUploadsService } from '@/modules/storage/pending-uploads.service'

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name)

  constructor(
    private readonly filesRepository: FilesRepository,
    private readonly storageService: StorageService,
    private readonly postsService: PostsService,
    private readonly aiSummaryService: AiSummaryService,
    private readonly ingestionService: IngestionService,
    private readonly pendingUploads: PendingUploadsService,
    private readonly fileRelease: FileReleaseService,
  ) {}

  async confirmUpload(
    postId: string,
    dto: ConfirmFileUploadDto,
    userId: string,
    scope: UniversityScope,
    options: { keepSummary?: boolean } = {},
  ) {
    const post = await this.postsService.findOne(postId, scope, { id: userId })
    if (!post.isOwner) throw new ForbiddenException('You do not own this post')

    if (!dto.key.startsWith(`posts/${userId}/`)) {
      throw new BadRequestException('Invalid file key')
    }

    const exists = await this.storageService.fileExists(dto.key)
    if (!exists) throw new BadRequestException('File has not been uploaded yet')

    const { preShare, ...fileDto } = dto
    const pendingRecord = await this.pendingUploads.getClaimableUpload(
      userId,
      fileDto,
      Boolean(preShare),
    )
    let file
    if (pendingRecord) {
      const claim = await this.filesRepository.createWithPendingClaim(postId, fileDto, userId)
      if (!claim.claimed) throw new BadRequestException('Uploaded file is no longer available')
      file = claim.file
    } else {
      file = await this.filesRepository.create(postId, fileDto)
    }

    if (post.summary && !options.keepSummary) {
      await this.postsService.clearSummary(postId)
    }

    this.afterAttach(file, post)

    const { postId: _postId, ...rest } = file
    return rest
  }

  /** Shared post-attachment pipeline for uploads and link copies. */
  afterAttach(file: { id: string; postId?: string }, post: { id: string; status: string }) {
    const postId = post.id
    // Ingest first, THEN summarise — not both at once.
    //
    // Dispatching them together meant the same S3 object was downloaded and parsed twice
    // concurrently: once to chunk it, once because summarisation always won the race against
    // its own chunks and fell through to extraction. Chained, summarisation reads the chunks
    // ingestion just wrote, so a single-file upload extracts once for indexing instead of twice.
    //
    // ingestFile is fire-and-forget: nothing awaits it, and there is no unhandledRejection
    // handler in this app, so an escaped rejection would take the process down. ingestFile
    // already records FAILED for the errors it can see; this catches the ones it cannot -- a
    // connection drop in its own findUnique or in its catch-block status write. The catch sits
    // BEFORE the chain so a failed ingest still yields a summary, built from extraction.
    void this.ingestionService
      .ingestFile(file.id)
      .catch((err: Error) => {
        this.logger.warn(`Ingestion dispatch failed for file ${file.id}: ${err.message}`)
      })
      .then(() => {
        if (post.status !== 'APPROVED') return
        return this.aiSummaryService.summarizePostWhenIngested(postId)
      })
      .catch((err: Error) => {
        this.logger.warn(`Summarisation after ingest failed for post ${postId}: ${err.message}`)
      })

    // Deliberately NOT chained. Screening is moderation: it must not wait on the embedding
    // pipeline, which takes ~90s for a long document. It reads only the first supported file,
    // so this is one extra extraction rather than one per file.
    void this.aiSummaryService.screenContent(postId)
  }

  async getReadingDoc(postId: string, fileId: string, scope: UniversityScope) {
    await this.postsService.assertPostInScope(postId, scope)
    const readingDoc = await this.filesRepository.findReadingDoc(postId, fileId)
    if (!readingDoc) throw new NotFoundException('Reading document not found')
    const blocks = await Promise.all(
      readingDoc.blocks.map(async (block) =>
        block.type === 'image'
          ? { ...block, url: await this.storageService.generatePresignedDownloadUrl(block.fileKey) }
          : block,
      ),
    )
    return { ...readingDoc, blocks }
  }

  async getDownloadUrl(postId: string, fileId: string, scope: UniversityScope) {
    await this.postsService.assertPostInScope(postId, scope)
    const file = await this.filesRepository.findById(fileId)
    if (!file) throw new NotFoundException('File not found')
    if (file.postId !== postId) throw new NotFoundException('File not found')
    const url = await this.storageService.generatePresignedDownloadUrl(file.key)
    return { url }
  }

  async recordDownload(postId: string, fileId: string, scope: UniversityScope) {
    await this.postsService.assertPostInScope(postId, scope)
    const file = await this.filesRepository.findById(fileId)
    if (!file) throw new NotFoundException('File not found')
    if (file.postId !== postId) throw new NotFoundException('File not found')
    await this.filesRepository.incrementDownloads(fileId)
  }

  async remove(postId: string, fileId: string, userId: string, userRole: UserRole) {
    const file = await this.filesRepository.findById(fileId)
    if (!file) throw new NotFoundException('File not found')
    if (file.postId !== postId) throw new NotFoundException('File not found')

    const isOwner = file.post.authorId === userId
    const isAdmin = userRole === UserRole.ADMIN
    if (!isOwner && !isAdmin) throw new ForbiddenException('You do not own this file')

    return this.fileRelease.releaseFile(fileId)
  }
}
