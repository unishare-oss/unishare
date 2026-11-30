import type { PrismaService } from '@/prisma/prisma.service'
import type { StorageService } from '@/modules/storage/storage.service'
import { FilesRepository } from './files.repository'
import { FileReleaseService } from './file-release.service'

describe('FileReleaseService.releaseFile', () => {
  const file = { id: 'file-1', key: 'copies/shared.pdf' }

  function setup(references: number) {
    let exists = true
    const tx = {
      $queryRaw: jest.fn(),
      file: {
        findUnique: jest.fn(async () => (exists ? file : null)),
        deleteMany: jest.fn(async () => {
          exists = false
          return { count: 1 }
        }),
        count: jest.fn(async () => references),
      },
    }
    const prisma = {
      $transaction: jest.fn(async (run: (client: typeof tx) => Promise<unknown>) => {
        try {
          return await run(tx)
        } catch (error) {
          exists = true
          throw error
        }
      }),
    }
    const storage = { deleteFile: jest.fn(), deleteFolder: jest.fn() }
    return {
      service: new FileReleaseService(
        new FilesRepository(prisma as unknown as PrismaService),
        storage as unknown as StorageService,
      ),
      storage,
      transaction: prisma.$transaction,
      exists: () => exists,
    }
  }

  it('removes file-specific reading images and keeps a shared object', async () => {
    const { service, storage, exists } = setup(1)

    await expect(service.releaseFile(file.id)).resolves.toEqual(file)

    expect(exists()).toBe(false)
    expect(storage.deleteFolder).toHaveBeenCalledWith('reading/file-1', expect.any(AbortSignal))
    expect(storage.deleteFile).not.toHaveBeenCalled()
  })

  it('removes the object when the last reference is released', async () => {
    const { service, storage } = setup(0)

    await service.releaseFile(file.id)

    expect(storage.deleteFile).toHaveBeenCalledWith(file.key, expect.any(AbortSignal))
  })

  it('reports a source storage failure and lets the release be retried', async () => {
    const { service, storage, exists } = setup(0)
    storage.deleteFile.mockRejectedValueOnce(new Error('storage unavailable'))

    await expect(service.releaseFile(file.id)).rejects.toThrow('storage unavailable')
    expect(exists()).toBe(true)
    await expect(service.releaseFile(file.id)).resolves.toEqual(file)
  })

  it('keeps the source object when reading-image cleanup fails', async () => {
    const { service, storage, exists } = setup(0)
    storage.deleteFolder.mockRejectedValueOnce(new Error('image cleanup failed'))

    await expect(service.releaseFile(file.id)).rejects.toThrow('image cleanup failed')
    expect(exists()).toBe(true)
    expect(storage.deleteFile).not.toHaveBeenCalled()
  })

  it('rolls back when storage reaches its deadline before the transaction times out', async () => {
    const { service, storage, transaction, exists } = setup(0)
    const abort = new AbortController()
    const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(abort.signal)
    const error = new DOMException('Storage timed out', 'TimeoutError')
    storage.deleteFolder.mockImplementation(async (_prefix: string, signal: AbortSignal) => {
      abort.abort(error)
      signal.throwIfAborted()
    })

    try {
      await expect(service.releaseFile(file.id)).rejects.toBe(error)
      expect(timeout).toHaveBeenCalledWith(29_000)
      expect(transaction).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({ timeout: 30_000 }),
      )
      expect(exists()).toBe(true)
      expect(storage.deleteFile).not.toHaveBeenCalled()
    } finally {
      timeout.mockRestore()
    }
  })
})
