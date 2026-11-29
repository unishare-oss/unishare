import * as dns from 'dns'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { LinkCopyStatus } from '@/generated/prisma/enums'
import type { PrismaService } from '@/prisma/prisma.service'
import * as addressPolicy from '@/modules/link-preview/address-policy'
import { LinkCopyReason } from '@/modules/link-preview/link-fetch-error'
import * as pinnedRequest from '@/modules/link-preview/pinned-request'
import { LINK_COPY_MAX_BYTES } from './link-copies.constants'
import { LinkCopiesProcessor } from './link-copies.processor'
import { LinkCopiesRepository } from './link-copies.repository'
import { storedZip } from '../../../test/fixtures/stored-zip'

jest.mock('@nestjs/bullmq', () => ({
  Processor: () => () => undefined,
  WorkerHost: class WorkerHost {},
}))

describe('LinkCopiesProcessor over HTTP', () => {
  const pdf = Buffer.from('%PDF-1.7\nfile bytes')
  const docx = readFileSync(join(__dirname, '../../../test/fixtures/sample.docx'))
  const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  const xlsx = storedZip({
    '[Content_Types].xml': '<Types>spreadsheetml</Types>',
    'xl/workbook.xml': '<workbook/>',
  })
  const xlsxMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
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
      post: { findFirst: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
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
      case '/spreadsheets/d/Grades_1/export?format=xlsx':
        res
          .writeHead(200, {
            'content-type': 'application/octet-stream',
            'content-disposition': "attachment; filename*=UTF-8''Class%20grades.xlsx",
          })
          .end(xlsx)
        break
      case '/document/d/SignIn/export?format=pdf':
        res.writeHead(302, { location: `http://accounts.google.com:${port}/auth-required` }).end()
        break
      case '/auth-required':
        res.writeHead(401).end('Sign in')
        break
      case '/document/d/Forbidden/export?format=pdf':
        res.writeHead(403).end('Forbidden')
        break
      case '/document/d/Unavailable/export?format=pdf':
        res.writeHead(200, { 'content-type': 'text/html' }).end('<html>Export unavailable</html>')
        break
      default:
        res.writeHead(200, { 'content-type': 'application/pdf' }).end(pdf)
    }
  })

  beforeAll(async () => {
    // Keep safeFetch and its pinned transport real. Only the fixture address is allowed here,
    // and the Google hostnames resolve to the fixture server without external DNS.
    jest.spyOn(addressPolicy, 'isPublicAddress').mockImplementation((ip) => ip === '127.0.0.1')
    jest.spyOn(dns.promises, 'lookup').mockImplementation((async (host: string) => {
      if (host !== 'accounts.google.com' && host !== 'docs.google.com') {
        throw new Error(`Unexpected DNS lookup: ${host}`)
      }
      return [{ address: '127.0.0.1', family: 4 }]
    }) as unknown as typeof dns.promises.lookup)
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', resolve)
    })
    port = (server.address() as AddressInfo).port
    origin = `http://127.0.0.1:${port}`

    // Route canonical Google export requests to the fixture server at the transport boundary.
    const fetchPinned = pinnedRequest.fetchPinned
    jest.spyOn(pinnedRequest, 'fetchPinned').mockImplementation((url, target, options) => {
      const fixtureUrl =
        url.origin === 'https://docs.google.com' ? new URL(url.pathname + url.search, origin) : url
      return fetchPinned(fixtureUrl, target, options)
    })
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

  function givenLink(path: string, linkOrigin = origin) {
    const url = linkOrigin + path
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

  it('copies an octet-stream Google Sheets export with its download name and share URL', async () => {
    const url = givenLink('/spreadsheets/d/Grades_1/edit?usp=sharing', 'https://docs.google.com')
    await processor.process(job)
    expect(storage.putObject).toHaveBeenCalledWith('posts/user-1/link-copy-1.xlsx', xlsx, xlsxMime)
    expect(db.file.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: 'Class grades.xlsx',
        mimeType: xlsxMime,
        copiedFromUrl: url,
      }),
    })
  })

  it.each([
    ['SignIn', LinkCopyReason.needs_sign_in],
    ['Forbidden', LinkCopyReason.couldnt_export],
    ['Unavailable', LinkCopyReason.couldnt_export],
  ])(
    'leaves the plain link in place when Google Docs export %s fails with %s',
    async (id, reason) => {
      givenLink(`/document/d/${id}/edit`, 'https://docs.google.com')
      await processor.process(job)
      expect(db.linkCopy.updateMany).toHaveBeenLastCalledWith({
        where: { id: 'copy-1', status: LinkCopyStatus.QUEUED },
        data: { status: LinkCopyStatus.FAILED, reason },
      })
      expect(storage.putObject).not.toHaveBeenCalled()
      expect(db.file.create).not.toHaveBeenCalled()
      expect(db.post.update).not.toHaveBeenCalled()
      expect(db.post.updateMany).not.toHaveBeenCalled()
    },
  )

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
