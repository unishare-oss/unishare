import * as dns from 'dns'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { LinkCopyStatus } from '@/generated/prisma/enums'
import type { PrismaService } from '@/prisma/prisma.service'
import * as addressPolicy from '@/modules/link-preview/address-policy'
import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import { LINK_COPY_MAX_BYTES } from './link-copies.constants'
import { LinkCopiesProcessor } from './link-copies.processor'
import { LinkCopiesRepository } from './link-copies.repository'

jest.mock('@nestjs/bullmq', () => ({
  Processor: () => () => undefined,
  WorkerHost: class WorkerHost {},
}))

describe('LinkCopiesProcessor over HTTP', () => {
  const pdf = Buffer.from('%PDF-1.7\nfile bytes')
  const docx = readFileSync(join(__dirname, '../../../test/fixtures/sample.docx'))
  const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  const key = 'posts/user-1/link-copy-1.pdf'
  const job = {
    data: { linkCopyId: 'copy-1' },
    attemptsMade: 0,
    opts: { attempts: 3 },
  } as Parameters<LinkCopiesProcessor['process']>[0]
  let origin: string
  let port: number
  function delegates() {
    return {
      linkCopy: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      post: { findFirst: jest.fn() },
      file: {
        create: jest.fn().mockResolvedValue({ id: 'file-1', postId: 'post-1' }),
        findFirst: jest.fn().mockResolvedValue(null),
      },
    }
  }
  let db: ReturnType<typeof delegates>
  let storage: { putObject: jest.Mock; deleteFile: jest.Mock }
  let files: { afterAttach: jest.Mock }
  let processor: LinkCopiesProcessor

  const server = createServer((req, res) => {
    switch (req.url) {
      case '/redirect.pdf':
        res.writeHead(302, { location: '/next-hop' }).end()
        break
      case '/next-hop':
        res.writeHead(302, { location: `http://accounts.google.com:${port}/signin` }).end()
        break
      case '/signin':
      case '/html.pdf':
        res.writeHead(200, { 'content-type': 'text/html' }).end('<html>Sign in</html>')
        break
      case '/junk.pdf':
        res.writeHead(200, { 'content-type': 'application/pdf' }).end('junk bytes')
        break
      case '/large.pdf':
        res.writeHead(200, { 'content-length': LINK_COPY_MAX_BYTES + 1 }).end()
        break
      case '/download.docx':
        res
          .writeHead(200, {
            'content-type': 'application/octet-stream',
            'content-disposition': "attachment; filename*=UTF-8''Seminar%20notes.docx",
          })
          .end(docx)
        break
      default:
        res.writeHead(200, { 'content-type': 'application/pdf' }).end(pdf)
    }
  })

  beforeAll(async () => {
    // Keep safeFetch and its pinned transport real. Only the fixture address is allowed here,
    // and the sign-in hostname resolves to the fixture server without external DNS.
    jest.spyOn(addressPolicy, 'isPublicAddress').mockImplementation((ip) => ip === '127.0.0.1')
    jest.spyOn(dns.promises, 'lookup').mockImplementation((async (host: string) => {
      if (host !== 'accounts.google.com') throw new Error(`Unexpected DNS lookup: ${host}`)
      return [{ address: '127.0.0.1', family: 4 }]
    }) as typeof dns.promises.lookup)
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    port = (server.address() as AddressInfo).port
    origin = `http://127.0.0.1:${port}`
  })

  afterAll(async () => {
    jest.restoreAllMocks()
    if (server.listening) await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  beforeEach(() => {
    db = delegates()
    storage = {
      putObject: jest.fn().mockResolvedValue(undefined),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    }
    files = { afterAttach: jest.fn() }
    const repository = new LinkCopiesRepository({
      ...db,
      $transaction: jest.fn((run) => run(db)),
    } as unknown as PrismaService)
    processor = new LinkCopiesProcessor(repository, storage as any, files as any)
  })

  function givenLink(path: string) {
    const url = origin + path
    db.linkCopy.findUnique.mockResolvedValue({
      id: 'copy-1',
      postId: 'post-1',
      requestedById: 'user-1',
      url,
      status: LinkCopyStatus.QUEUED,
    })
    db.post.findFirst.mockResolvedValue({
      id: 'post-1',
      status: 'APPROVED',
      externalUrl: url,
      description: null,
    })
    return url
  }

  it('copies a PDF and uses the decoded and sanitized URL filename', async () => {
    const url = givenLink('/Week%201%3A%20Notes.pdf')
    await processor.process(job)
    expect(storage.putObject).toHaveBeenCalledWith(key, pdf, 'application/pdf')
    expect(db.file.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        key,
        name: 'Week 1- Notes.pdf',
        copiedFromUrl: url,
      }),
    })
    expect(db.linkCopy.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: { status: LinkCopyStatus.COPIED, bytes: pdf.length, fileId: 'file-1' },
      }),
    )
    expect(files.afterAttach).toHaveBeenCalled()
    expect(storage.deleteFile).not.toHaveBeenCalled()
  })

  it('identifies octet-stream DOCX and prefers the Content-Disposition filename', async () => {
    givenLink('/download.docx')
    await processor.process(job)
    expect(storage.putObject).toHaveBeenCalledWith('posts/user-1/link-copy-1.docx', docx, docxMime)
    expect(db.file.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ name: 'Seminar notes.docx', mimeType: docxMime }),
    })
  })

  it.each([
    ['/redirect.pdf', LinkCopyReason.needs_sign_in],
    ['/large.pdf', LinkCopyReason.too_large],
    ['/html.pdf', LinkCopyReason.not_a_file],
    ['/junk.pdf', LinkCopyReason.not_a_file],
  ])('rejects %s with %s', async (path, reason) => {
    givenLink(path)
    await processor.process(job)
    expect(db.linkCopy.updateMany).toHaveBeenLastCalledWith({
      where: { id: 'copy-1', status: LinkCopyStatus.QUEUED },
      data: { status: LinkCopyStatus.FAILED, reason },
    })
    expect(storage.putObject).not.toHaveBeenCalled()
    expect(db.file.create).not.toHaveBeenCalled()
  })

  it.each([
    ['the post was soft deleted', null],
    ['the URL was edited out', { id: 'post-1', externalUrl: null, description: 'Updated post' }],
  ])(
    'ends the copy as failed and deletes the uploaded object when %s',
    async (_label, livePost) => {
      givenLink('/notes.pdf')
      db.post.findFirst.mockResolvedValue(livePost)
      await processor.process(job)
      expect(storage.putObject).toHaveBeenCalledWith(key, pdf, 'application/pdf')
      expect(db.post.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'post-1', deletedAt: null } }),
      )
      expect(db.linkCopy.updateMany).toHaveBeenLastCalledWith({
        where: { id: 'copy-1', status: LinkCopyStatus.QUEUED },
        data: { status: LinkCopyStatus.FAILED, reason: 'unreachable' },
      })
      expect(db.linkCopy.deleteMany).not.toHaveBeenCalled()
      expect(storage.deleteFile).toHaveBeenCalledWith(key)
      expect(db.file.create).not.toHaveBeenCalled()
      expect(files.afterAttach).not.toHaveBeenCalled()
    },
  )
})
