import { Injectable, Logger } from '@nestjs/common'
import { buildPdfReadingDoc } from './pdf-reading-doc'
import { ReadingDocRepository } from './reading-doc.repository'
import type { ReadingBuildResult } from './reading-doc.types'

@Injectable()
export class ReadingDocService {
  private readonly logger = new Logger(ReadingDocService.name)

  constructor(private readonly repository: ReadingDocRepository) {}

  async buildAndStore(id: string, buffer: Buffer): Promise<void> {
    await this.repository.save(id, await this.build(id, buffer))
  }

  async backfill(id: string, download: () => Promise<Buffer>): Promise<void> {
    // Leave the row eligible for the next sweep if storage fails.
    const buffer = await download()
    await this.repository.save(id, await this.build(id, buffer), true)
  }

  private async build(id: string, buffer: Buffer): Promise<ReadingBuildResult> {
    try {
      return await buildPdfReadingDoc(buffer)
    } catch (err) {
      this.logger.warn(`Failed to build Reading view for file ${id}: ${(err as Error).message}`)
      return { status: 'FAILED' }
    }
  }
}
