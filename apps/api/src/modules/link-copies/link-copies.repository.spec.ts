import { LinkCopyStatus } from '@/generated/prisma/enums'
import type { PrismaService } from '@/prisma/prisma.service'
import { LinkCopiesRepository } from './link-copies.repository'

describe('LinkCopiesRepository.attach', () => {
  const url = 'https://example.com/notes.pdf'
  const fileData = {
    key: 'posts/user-1/link-copy-1.pdf',
    name: 'notes.pdf',
    size: 20,
    mimeType: 'application/pdf',
    copiedFromUrl: url,
  }
  const post = {
    id: 'post-1',
    status: 'APPROVED',
    externalUrl: null,
    description: `Read <${url}?utm_source=share>.`,
  }
  const file = { id: 'file-1', ...fileData }
  let tx: ReturnType<typeof transaction>
  let repository: LinkCopiesRepository

  function transaction() {
    return {
      linkCopy: {
        findUnique: jest.fn().mockResolvedValue({
          postId: post.id,
          url,
          status: LinkCopyStatus.QUEUED,
          startedAt: null,
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      post: { findFirst: jest.fn().mockResolvedValue(post) },
      file: { create: jest.fn().mockResolvedValue(file) },
    }
  }

  beforeEach(() => {
    tx = transaction()
    repository = new LinkCopiesRepository({
      $transaction: jest.fn((run) => run(tx)),
    } as unknown as PrismaService)
  })

  it('attaches a file and moves the queued copy to COPIED', async () => {
    await expect(repository.attach('copy-1', fileData)).resolves.toEqual({ file, post })
    expect(tx.file.create).toHaveBeenCalledWith({
      data: { ...fileData, postId: post.id, copiedAt: expect.any(Date) },
    })
    expect(tx.linkCopy.updateMany).toHaveBeenCalledWith({
      where: { id: 'copy-1', status: LinkCopyStatus.QUEUED },
      data: { status: LinkCopyStatus.COPIED, bytes: fileData.size, fileId: file.id },
    })
  })

  it.each([
    ['the post is gone', null],
    ['the URL was edited out', { ...post, description: 'Updated without the link' }],
  ])('ends the started copy as failed right away when %s', async (_label, livePost) => {
    tx.post.findFirst.mockResolvedValue(livePost)
    await expect(repository.attach('copy-1', fileData)).resolves.toBeNull()
    expect(tx.post.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: post.id, deletedAt: null },
      }),
    )
    expect(tx.linkCopy.updateMany).toHaveBeenCalledWith({
      where: { id: 'copy-1', status: LinkCopyStatus.QUEUED },
      data: { status: LinkCopyStatus.FAILED, reason: 'unreachable' },
    })
    expect(tx.linkCopy.deleteMany).not.toHaveBeenCalled()
    expect(tx.file.create).not.toHaveBeenCalled()
  })
})

describe('LinkCopiesRepository.attachReused', () => {
  const url = 'https://example.com/notes.pdf'
  const source = {
    id: 'source',
    key: 'posts/user-1/link-copy-1.pdf',
    name: 'notes.pdf',
    size: 20,
    mimeType: 'application/pdf',
    copiedFromUrl: 'https://example.com/Notes.pdf#old',
    copiedAt: new Date('2026-11-01T00:00:00Z'),
  }
  const post = { id: 'post-2', status: 'APPROVED', externalUrl: url, description: null }
  let tx: any
  let prisma: any
  let repository: LinkCopiesRepository

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      linkCopy: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ postId: 'post-2', url, status: LinkCopyStatus.QUEUED }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      post: { findFirst: jest.fn().mockResolvedValue(post) },
      file: {
        findUnique: jest.fn().mockResolvedValue(source),
        findFirst: jest.fn().mockResolvedValue({ id: 'source' }),
        create: jest.fn().mockResolvedValue({ id: 'file-2' }),
      },
    }
    prisma = { $transaction: jest.fn((run) => run(tx)) }
    repository = new LinkCopiesRepository(prisma as unknown as PrismaService)
  })

  it('locks the key, creates a File on the same key and records zero bytes', async () => {
    await repository.attachReused('copy-2', 'source')
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { timeout: 35_000 })
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1)
    expect(tx.file.create).toHaveBeenCalledWith({
      data: {
        postId: 'post-2',
        key: source.key,
        name: source.name,
        size: source.size,
        mimeType: source.mimeType,
        copiedFromUrl: url,
        copiedAt: source.copiedAt,
      },
    })
    expect(tx.linkCopy.updateMany).toHaveBeenCalledWith({
      where: { id: 'copy-2', status: LinkCopyStatus.QUEUED },
      data: { status: LinkCopyStatus.COPIED, bytes: 0, fileId: 'file-2' },
    })
  })

  it('reports vanished when the source is gone after the lock', async () => {
    tx.file.findFirst.mockResolvedValue(null)
    await expect(repository.attachReused('copy-2', 'source')).resolves.toBe('vanished')
    expect(tx.file.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'source', post: { deletedAt: null } } }),
    )
    expect(tx.file.create).not.toHaveBeenCalled()
  })

  it('returns null and creates nothing when the post is gone', async () => {
    tx.post.findFirst.mockResolvedValue(null)
    await expect(repository.attachReused('copy-2', 'source')).resolves.toBeNull()
    expect(tx.file.create).not.toHaveBeenCalled()
  })
})
