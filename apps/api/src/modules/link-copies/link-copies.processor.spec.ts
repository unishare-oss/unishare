import { LinkCopyStatus } from '@/generated/prisma/enums'
import { Readable } from 'node:stream'
import * as safeFetchModule from '@/modules/link-preview/safe-fetch'
import { LinkCopyReason, LinkFetchError } from '@/modules/link-preview/link-fetch-error'
import { LinkCopiesProcessor } from './link-copies.processor'

jest.mock('@nestjs/bullmq', () => ({
  Processor: () => () => undefined,
  InjectQueue: () => () => undefined,
  WorkerHost: class WorkerHost {},
}))

describe('LinkCopiesProcessor', () => {
  let repository: any
  let storage: any
  let files: any
  let processor: LinkCopiesProcessor
  const copy = {
    id: 'copy-1',
    postId: 'post-1',
    requestedById: 'user-1',
    url: 'https://example.com/lecture.pdf',
    status: LinkCopyStatus.QUEUED,
  }
  const attached = {
    file: { id: 'file-1', postId: 'post-1' },
    post: { id: 'post-1', status: 'APPROVED' },
  }
  const job = (attemptsMade = 0, attempts = 3) =>
    ({
      data: { linkCopyId: copy.id },
      attemptsMade,
      opts: { attempts },
    }) as any
  const response = (bytes = Buffer.from('%PDF-1.7\nfile bytes'), finalUrl = copy.url) => ({
    status: 200,
    hops: [],
    headers: { 'content-type': 'application/octet-stream' },
    finalUrl,
    body: Readable.from([bytes]),
  })

  beforeEach(() => {
    repository = {
      findForJob: jest.fn().mockResolvedValue(copy),
      markStarted: jest.fn().mockResolvedValue({ count: 1 }),
      attach: jest.fn().mockResolvedValue(attached),
      findReusableFile: jest.fn().mockResolvedValue(null),
      attachReused: jest.fn(),
      failQueued: jest.fn().mockResolvedValue({ count: 1 }),
    }
    storage = {
      putObject: jest.fn().mockResolvedValue(undefined),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    }
    files = { afterAttach: jest.fn() }
    processor = new LinkCopiesProcessor(repository, storage, files)
    jest.spyOn(safeFetchModule, 'safeFetch').mockResolvedValue(response() as any)
  })

  afterEach(() => jest.restoreAllMocks())

  it('attaches a magic-byte matched file through the common post-attachment pipeline', async () => {
    await processor.process(job())
    expect(storage.putObject).toHaveBeenCalledWith(
      'posts/user-1/link-copy-1.pdf',
      expect.any(Buffer),
      'application/pdf',
    )
    expect(repository.attach).toHaveBeenCalledWith(
      'copy-1',
      expect.objectContaining({
        name: 'lecture.pdf',
        copiedFromUrl: copy.url,
      }),
    )
    expect(files.afterAttach).toHaveBeenCalledWith(attached.file, attached.post)
  })

  it('fetches a Google export while reusing and attributing by share URL', async () => {
    const url = 'https://docs.google.com/document/d/Notes_1/edit?usp=sharing'
    const exportUrl = 'https://docs.google.com/document/d/Notes_1/export?format=pdf'
    repository.findForJob.mockResolvedValue({ ...copy, url })
    jest.mocked(safeFetchModule.safeFetch).mockResolvedValue({
      ...response(undefined, exportUrl),
      headers: {
        'content-type': 'application/octet-stream',
        'content-disposition': 'attachment; filename="Lecture notes.pdf"',
      },
    })

    await processor.process(job())

    expect(safeFetchModule.safeFetch).toHaveBeenCalledWith(exportUrl, expect.any(Object))
    expect(repository.findReusableFile).toHaveBeenCalledWith(url, expect.any(Date))
    expect(repository.attach).toHaveBeenCalledWith(
      copy.id,
      expect.objectContaining({
        name: 'Lecture notes.pdf',
        mimeType: 'application/pdf',
        copiedFromUrl: url,
      }),
    )
  })

  it.each([
    [200, '<!DOCTYPE html><html>Export unavailable</html>', [], LinkCopyReason.couldnt_export],
    [403, 'Forbidden', [], LinkCopyReason.couldnt_export],
    [404, '%PDF-1.7\nerror body', [], LinkCopyReason.couldnt_export],
    [403, 'Forbidden', ['https://accounts.google.com/signin'], LinkCopyReason.needs_sign_in],
  ])(
    'classifies Google export status %i with body %s and hops %j',
    async (status, body, hops, reason) => {
      const url = 'https://docs.google.com/document/d/Notes_1/edit'
      repository.findForJob.mockResolvedValue({ ...copy, url })
      jest.mocked(safeFetchModule.safeFetch).mockResolvedValue({
        ...response(Buffer.from(body), 'https://docs.google.com/download'),
        status,
        hops,
      })

      await processor.process(job())

      expect(repository.failQueued).toHaveBeenCalledWith(copy.id, reason)
      expect(storage.putObject).not.toHaveBeenCalled()
    },
  )

  it.each([
    [500, '%PDF-1.7\nerror body', 'application/pdf'],
    [503, '<html>Service unavailable</html>', 'text/html'],
  ])(
    'retries a Google export HTTP %i and fails only on the last attempt',
    async (status, body, type) => {
      const url = 'https://docs.google.com/document/d/Notes_1/edit'
      const exportUrl = 'https://docs.google.com/document/d/Notes_1/export?format=pdf'
      repository.findForJob.mockResolvedValue({ ...copy, url })
      jest.mocked(safeFetchModule.safeFetch).mockImplementation(async () => ({
        ...response(Buffer.from(body), exportUrl),
        status,
        headers: { 'content-type': type },
      }))

      await expect(processor.process(job(0, 3))).rejects.toMatchObject({
        reason: LinkCopyReason.unreachable,
      })
      expect(repository.failQueued).not.toHaveBeenCalled()

      await expect(processor.process(job(2, 3))).resolves.toBeUndefined()
      expect(repository.failQueued).toHaveBeenCalledWith(copy.id, LinkCopyReason.unreachable)
      expect(repository.attach).not.toHaveBeenCalled()
      expect(storage.putObject).not.toHaveBeenCalled()
    },
  )

  it('reuses a recent file for the same URL without fetching or uploading', async () => {
    repository.findReusableFile.mockResolvedValue({ id: 'source' })
    repository.attachReused.mockResolvedValue(attached)
    await processor.process(job())
    expect(repository.findReusableFile).toHaveBeenCalledWith(copy.url, expect.any(Date))
    expect(repository.attachReused).toHaveBeenCalledWith('copy-1', 'source')
    expect(safeFetchModule.safeFetch).not.toHaveBeenCalled()
    expect(storage.putObject).not.toHaveBeenCalled()
    expect(files.afterAttach).toHaveBeenCalledWith(attached.file, attached.post)
  })

  it('fetches normally when the reusable file vanished before the lock', async () => {
    repository.findReusableFile.mockResolvedValue({ id: 'source' })
    repository.attachReused.mockResolvedValue('vanished')
    await processor.process(job())
    expect(safeFetchModule.safeFetch).toHaveBeenCalled()
    expect(repository.attach).toHaveBeenCalled()
  })

  it('retries the lookup once when the first source vanished, then reuses another', async () => {
    repository.findReusableFile
      .mockResolvedValueOnce({ id: 'gone' })
      .mockResolvedValueOnce({ id: 'other' })
    repository.attachReused.mockResolvedValueOnce('vanished').mockResolvedValueOnce(attached)
    await processor.process(job())
    expect(repository.attachReused).toHaveBeenNthCalledWith(2, 'copy-1', 'other')
    expect(safeFetchModule.safeFetch).not.toHaveBeenCalled()
  })

  it('looks only 30 days back', async () => {
    const now = Date.now()
    jest.spyOn(Date, 'now').mockReturnValue(now)
    await processor.process(job())
    const since = repository.findReusableFile.mock.calls[0][1] as Date
    expect(now - since.getTime()).toBe(30 * 24 * 60 * 60 * 1000)
  })

  it('stops quietly when the copy ended during a reuse attach', async () => {
    repository.findReusableFile.mockResolvedValue({ id: 'source' })
    repository.attachReused.mockResolvedValue(null)
    await processor.process(job())
    expect(safeFetchModule.safeFetch).not.toHaveBeenCalled()
    expect(files.afterAttach).not.toHaveBeenCalled()
    expect(repository.failQueued).not.toHaveBeenCalled()
  })

  it('keeps the committed copy and object when afterAttach throws', async () => {
    files.afterAttach.mockImplementation(() => {
      throw new Error('post-commit failure')
    })
    await expect(processor.process(job())).resolves.toBeUndefined()
    expect(storage.deleteFile).not.toHaveBeenCalled()
    expect(repository.failQueued).not.toHaveBeenCalled()
  })

  it('leaves the row queued and rethrows an infrastructure error before the final attempt', async () => {
    const error = new Error('storage unavailable')
    storage.putObject.mockRejectedValueOnce(error)
    await expect(processor.process(job(0, 3))).rejects.toBe(error)
    expect(repository.failQueued).not.toHaveBeenCalled()
  })

  it('cleans up and marks a final infrastructure failure without rethrowing', async () => {
    repository.attach.mockRejectedValue(new Error('database failure'))
    await expect(processor.process(job(2, 3))).resolves.toBeUndefined()
    expect(storage.deleteFile).toHaveBeenCalledWith('posts/user-1/link-copy-1.pdf')
    expect(repository.failQueued).toHaveBeenCalledWith('copy-1', LinkCopyReason.unreachable)
  })

  it('rethrows retryable network failures before the final attempt', async () => {
    jest
      .spyOn(safeFetchModule, 'safeFetch')
      .mockRejectedValue(new LinkFetchError(LinkCopyReason.timeout))
    await expect(processor.process(job(0, 3))).rejects.toMatchObject({
      reason: LinkCopyReason.timeout,
    })
    expect(repository.failQueued).not.toHaveBeenCalled()
  })

  it('allows the queued row to complete on a retry after a network failure', async () => {
    const fetch = jest
      .spyOn(safeFetchModule, 'safeFetch')
      .mockRejectedValueOnce(new LinkFetchError(LinkCopyReason.unreachable))
      .mockResolvedValueOnce(response() as any)
    await expect(processor.process(job(0, 3))).rejects.toMatchObject({
      reason: LinkCopyReason.unreachable,
    })
    await expect(processor.process(job(1, 3))).resolves.toBeUndefined()
    expect(repository.markStarted).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(files.afterAttach).toHaveBeenCalledWith(attached.file, attached.post)
    expect(repository.failQueued).not.toHaveBeenCalled()
  })

  it('marks a retryable network failure on the final attempt', async () => {
    jest
      .spyOn(safeFetchModule, 'safeFetch')
      .mockRejectedValue(new LinkFetchError(LinkCopyReason.unreachable))
    await expect(processor.process(job(2, 3))).resolves.toBeUndefined()
    expect(repository.failQueued).toHaveBeenCalledWith('copy-1', LinkCopyReason.unreachable)
  })

  it('requires magic bytes even when the URL ends in PDF', async () => {
    jest
      .spyOn(safeFetchModule, 'safeFetch')
      .mockResolvedValue(response(Buffer.from('not a pdf')) as any)
    await processor.process(job())
    expect(repository.failQueued).toHaveBeenCalledWith('copy-1', LinkCopyReason.not_a_file)
    expect(storage.putObject).not.toHaveBeenCalled()
  })

  it.each([
    ['accounts.google.com', LinkCopyReason.needs_sign_in],
    ['example.com', LinkCopyReason.not_a_file],
  ])('classifies HTML from %s', async (host, reason) => {
    const htmlUrl = `https://${host}/login`
    jest
      .spyOn(safeFetchModule, 'safeFetch')
      .mockResolvedValue(response(Buffer.from('<html>login</html>'), htmlUrl) as any)
    await processor.process(job())
    expect(repository.failQueued).toHaveBeenCalledWith('copy-1', reason)
  })

  it('does not fetch a copy that is no longer queued', async () => {
    repository.findForJob.mockResolvedValue({ ...copy, status: LinkCopyStatus.COPIED })
    await processor.process(job())
    expect(safeFetchModule.safeFetch).not.toHaveBeenCalled()
  })
})
