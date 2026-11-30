import { Injectable } from '@nestjs/common'
import { StorageService } from '@/modules/storage/storage.service'
import { FilesRepository } from './files.repository'

@Injectable()
export class FileReleaseService {
  constructor(
    private readonly files: FilesRepository,
    private readonly storage: StorageService,
  ) {}

  releaseFile(fileId: string) {
    return this.files.release(fileId, async (key, remaining, signal) => {
      // If image cleanup fails, leave the source object available for a retry.
      await this.storage.deleteFolder(`reading/${fileId}`, signal)
      if (remaining === 0) await this.storage.deleteFile(key, signal)
    })
  }
}
