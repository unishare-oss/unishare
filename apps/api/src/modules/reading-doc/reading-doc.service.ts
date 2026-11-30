import { Injectable, Logger } from '@nestjs/common'
import { StorageService } from '@/modules/storage/storage.service'
import { buildDocxReadingDoc, type ReadingImageAsset } from './docx-reading-doc'
import { buildPdfReadingDoc } from './pdf-reading-doc'
import { ReadingDocRepository } from './reading-doc.repository'
import { DOCX_MIME_TYPE, type ReadingBuildResult } from './reading-doc.types'

@Injectable()
export class ReadingDocService {
  private readonly logger = new Logger(ReadingDocService.name)

  constructor(
    private readonly repository: ReadingDocRepository,
    private readonly storage: StorageService,
  ) {}

  async buildAndStore(id: string, buffer: Buffer, mimeType: string): Promise<void> {
    await this.buildUploadAndSave(id, buffer, mimeType, false)
  }

  async backfill(id: string, mimeType: string, download: () => Promise<Buffer>): Promise<void> {
    // Leave the row eligible for the next sweep if storage fails.
    const buffer = await download()
    await this.buildUploadAndSave(id, buffer, mimeType, true)
  }

  private async buildUploadAndSave(
    id: string,
    buffer: Buffer,
    mimeType: string,
    backfill: boolean,
  ): Promise<void> {
    const { result, images } = await this.build(id, buffer, mimeType)
    // A storage failure throws before the save, so the row stays NOT_BUILT and is retried.
    for (const image of images) {
      await this.storage.putObject(image.fileKey, image.bytes, image.contentType)
    }
    await this.repository.save(id, result, backfill)
  }

  private async build(
    id: string,
    buffer: Buffer,
    mimeType: string,
  ): Promise<{ result: ReadingBuildResult; images: ReadingImageAsset[] }> {
    try {
      if (mimeType === DOCX_MIME_TYPE) {
        const { images, ...result } = await buildDocxReadingDoc(buffer, id)
        return { result, images }
      }
      return { result: await buildPdfReadingDoc(buffer), images: [] }
    } catch (err) {
      this.logger.warn(`Failed to build Reading view for file ${id}: ${(err as Error).message}`)
      return { result: { status: 'FAILED' }, images: [] }
    }
  }
}
