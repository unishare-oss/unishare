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
