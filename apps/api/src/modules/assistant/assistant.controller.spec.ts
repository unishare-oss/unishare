import { ServiceUnavailableException } from '@nestjs/common'
import { EventEmitter } from 'node:events'
import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common'
import type { Response } from 'express'
import { AssistantController, KEEP_ALIVE_MS } from './assistant.controller'
import type { AssistantService } from './assistant.service'
import type { UserSession } from '@/auth/auth.config'

const SESSION = {
  user: { id: 'u1', name: 'Ploy', isAnonymous: false, universityId: 'k' },
} as unknown as UserSession
const USER = { id: 'u1', name: 'Ploy', isAnonymous: false, universityName: 'KMUTT' }

function fakeResponse() {
  const res = new EventEmitter() as EventEmitter & {
    writeHead: jest.Mock
    flushHeaders: jest.Mock
    write: jest.Mock
    end: jest.Mock
  }
  res.writeHead = jest.fn()
  res.flushHeaders = jest.fn()
  res.write = jest.fn()
  res.end = jest.fn()
  return res
}

describe('AssistantController', () => {
  let service: Record<string, jest.Mock>
  let controller: AssistantController

  beforeEach(() => {
    service = {
      userFromSession: jest.fn().mockResolvedValue(USER),
      sendMessage: jest.fn(),
      listConversations: jest.fn(),
      status: jest.fn(),
      confirmAction: jest.fn().mockResolvedValue({ id: 'a1', status: 'CONFIRMED' }),
      cancelAction: jest.fn().mockResolvedValue({ id: 'a1', status: 'CANCELLED' }),
      listActions: jest.fn().mockResolvedValue([]),
      listSurfaces: jest.fn().mockResolvedValue([]),
    }
    controller = new AssistantController(service as unknown as AssistantService)
  })

  describe('POST conversations/:id/messages', () => {
    it('streams each event as an SSE frame, then ends', async () => {
      service.sendMessage.mockImplementation(async function* () {
        yield { type: 'text', delta: 'Hi' }
        yield { type: 'done', messageId: 'm1' }
      })
      const res = fakeResponse()

      await controller.sendMessage('c1', { text: 'Hello' }, SESSION, res as unknown as Response)

      expect(service.sendMessage).toHaveBeenCalledWith(
        'c1',
        USER,
        'Hello',
        expect.any(AbortSignal),
        undefined,
      )
      expect(res.writeHead).toHaveBeenCalledWith(
        200,
        expect.objectContaining({ 'Content-Type': 'text/event-stream' }),
      )
      expect(res.write.mock.calls.map((c) => c[0])).toEqual([
        'data: {"type":"text","delta":"Hi"}\n\n',
        'data: {"type":"done","messageId":"m1"}\n\n',
      ])
      expect(res.end).toHaveBeenCalled()
    })

    describe('keep-alive', () => {
      beforeEach(() => jest.useFakeTimers())
      afterEach(() => jest.useRealTimers())

      /** A reply that waits on `release()` before it finishes, as one waiting on a slow model does. */
      function slowReply() {
        let release: () => void = () => undefined
        const gate = new Promise<void>((resolve) => (release = resolve))
        service.sendMessage.mockImplementation(async function* () {
          yield { type: 'text', delta: 'Hi' }
          await gate
          yield { type: 'done', messageId: 'm1' }
        })
        return release
      }

      it('sends a comment frame whenever the reply has been quiet for a while', async () => {
        const release = slowReply()
        const res = fakeResponse()

        const done = controller.sendMessage(
          'c1',
          { text: 'Hello' },
          SESSION,
          res as unknown as Response,
        )
        await jest.advanceTimersByTimeAsync(KEEP_ALIVE_MS * 2)
        const quiet = res.write.mock.calls.map((c) => c[0]) as string[]
        release()
        await done

        expect(quiet.filter((frame) => frame === ': keep-alive\n\n')).toHaveLength(2)
        // A comment is not an event: readers skip it, and it never holds data.
        expect(quiet.filter((frame) => frame.startsWith('data:'))).toEqual([
          'data: {"type":"text","delta":"Hi"}\n\n',
        ])
      })

      it('stops sending them once the reply has ended', async () => {
        const release = slowReply()
        const res = fakeResponse()

        const done = controller.sendMessage(
          'c1',
          { text: 'Hello' },
          SESSION,
          res as unknown as Response,
        )
        release()
        await done
        const before = res.write.mock.calls.length
        await jest.advanceTimersByTimeAsync(KEEP_ALIVE_MS * 3)

        expect(res.write.mock.calls).toHaveLength(before)
        expect(jest.getTimerCount()).toBe(0)
      })

      it('sends none to a student who has gone', async () => {
        const release = slowReply()
        const res = fakeResponse()

        const done = controller.sendMessage(
          'c1',
          { text: 'Hello' },
          SESSION,
          res as unknown as Response,
        )
        await jest.advanceTimersByTimeAsync(1)
        res.emit('close')
        await jest.advanceTimersByTimeAsync(KEEP_ALIVE_MS * 2)
        release()
        await done

        expect(res.write.mock.calls.map((c) => c[0])).not.toContain(': keep-alive\n\n')
      })
    })

    it('passes the page context on to the service', async () => {
      service.sendMessage.mockImplementation(async function* () {
        yield { type: 'done', messageId: 'm1' }
      })
      const context = { route: '/posts/abc', postId: 'abc' }

      await controller.sendMessage(
        'c1',
        { text: 'explain this', context },
        SESSION,
        fakeResponse() as unknown as Response,
      )

      expect(service.sendMessage).toHaveBeenCalledWith(
        'c1',
        USER,
        'explain this',
        expect.any(AbortSignal),
        context,
      )
    })

    it.each([
      ['404', new NotFoundException('Conversation not found')],
      ['429', new HttpException('limit', HttpStatus.TOO_MANY_REQUESTS)],
    ])('a %s before the first event is thrown before any header is sent', async (_c, error) => {
      // A stream whose first next() rejects, as the service's checks do.
      service.sendMessage.mockReturnValue({
        [Symbol.asyncIterator]: () => ({
          next: () => Promise.reject(error),
          return: () => Promise.resolve({ done: true, value: undefined }),
        }),
      })
      const res = fakeResponse()

      await expect(
        controller.sendMessage('c1', { text: 'Hello' }, SESSION, res as unknown as Response),
      ).rejects.toBe(error)
      expect(res.writeHead).not.toHaveBeenCalled()
    })

    it('a failure after streaming started is sent as an error event', async () => {
      service.sendMessage.mockImplementation(async function* () {
        yield { type: 'text', delta: 'Hi' }
        throw new HttpException('busy', HttpStatus.SERVICE_UNAVAILABLE)
      })
      const res = fakeResponse()

      await controller.sendMessage('c1', { text: 'Hello' }, SESSION, res as unknown as Response)

      expect(res.write).toHaveBeenLastCalledWith(
        'data: {"type":"error","status":503,"message":"busy"}\n\n',
      )
      expect(res.end).toHaveBeenCalled()
    })

    it('aborts the generation when the student closes the connection', async () => {
      let signal: AbortSignal | undefined
      const res = fakeResponse()
      service.sendMessage.mockImplementation(async function* (
        _id: string,
        _u: unknown,
        _t: string,
        s: AbortSignal,
      ) {
        signal = s
        yield { type: 'text', delta: 'a' }
        res.emit('close')
        yield { type: 'text', delta: 'b' }
      })

      await controller.sendMessage('c1', { text: 'Hello' }, SESSION, res as unknown as Response)

      expect(signal?.aborted).toBe(true)
      expect(res.write).toHaveBeenCalledTimes(1)
    })
  })

  describe('cleanup', () => {
    it('aborts when the student leaves before the first chunk arrives', async () => {
      let signal: AbortSignal | undefined
      const res = fakeResponse()
      service.sendMessage.mockImplementation(async function* (
        _id: string,
        _u: unknown,
        _t: string,
        s: AbortSignal,
      ) {
        signal = s
        res.emit('close')
        yield { type: 'text', delta: 'late' }
      })

      await controller.sendMessage('c1', { text: 'Hello' }, SESSION, res as unknown as Response)

      expect(signal?.aborted).toBe(true)
      expect(res.write).not.toHaveBeenCalled()
    })

    // Gemini's abort surfaces as an error from the first pull. Nobody is listening any more, so
    // there is nothing to answer and nothing to report.
    it('ends quietly when the student leaves and the abort makes the first pull fail', async () => {
      const res = fakeResponse()
      service.sendMessage.mockImplementation(async function* (
        _id: string,
        _u: unknown,
        _t: string,
        s: AbortSignal,
      ) {
        res.emit('close')
        if (s.aborted)
          throw new ServiceUnavailableException('The Assistant is not available right now')
        yield { type: 'text', delta: 'never' }
      })

      await expect(
        controller.sendMessage('c1', { text: 'Hello' }, SESSION, res as unknown as Response),
      ).resolves.toBeUndefined()
      expect(res.write).not.toHaveBeenCalled()
      expect(res.writeHead).not.toHaveBeenCalled()
    })

    it('still answers with the real status when the first pull fails and the student is there', async () => {
      const res = fakeResponse()
      service.sendMessage.mockImplementation(async function* () {
        yield* []
        throw new ServiceUnavailableException('The Assistant is busy, try again in a minute')
      })

      await expect(
        controller.sendMessage('c1', { text: 'Hello' }, SESSION, res as unknown as Response),
      ).rejects.toThrow(ServiceUnavailableException)
    })

    it('aborts when the student leaves while their profile is still loading', async () => {
      let signal: AbortSignal | undefined
      const res = fakeResponse()
      service.userFromSession.mockImplementation(async () => {
        res.emit('close')
        return USER
      })
      service.sendMessage.mockImplementation(async function* (
        _id: string,
        _u: unknown,
        _t: string,
        s: AbortSignal,
      ) {
        signal = s
        yield { type: 'text', delta: 'late' }
      })

      await controller.sendMessage('c1', { text: 'Hello' }, SESSION, res as unknown as Response)

      expect(signal?.aborted).toBe(true)
      expect(res.writeHead).not.toHaveBeenCalled()
    })

    it('does not abort a reply that has already been sent in full', async () => {
      let signal: AbortSignal | undefined
      const res = Object.assign(fakeResponse(), { writableFinished: false })
      res.end.mockImplementation(() => {
        res.writableFinished = true
        res.emit('close')
      })
      service.sendMessage.mockImplementation(async function* (
        _id: string,
        _u: unknown,
        _t: string,
        s: AbortSignal,
      ) {
        signal = s
        yield { type: 'done', messageId: 'm1' }
      })

      await controller.sendMessage('c1', { text: 'Hello' }, SESSION, res as unknown as Response)

      expect(signal?.aborted).toBe(false)
    })

    it('still ends the response when saving the interrupted reply fails', async () => {
      const res = fakeResponse()
      service.sendMessage.mockImplementation(async function* () {
        try {
          yield { type: 'text', delta: 'a' }
          res.emit('close')
          yield { type: 'text', delta: 'b' }
        } finally {
          // eslint-disable-next-line no-unsafe-finally
          throw new Error('db down')
        }
      })

      await controller.sendMessage('c1', { text: 'Hello' }, SESSION, res as unknown as Response)

      expect(res.end).toHaveBeenCalled()
    })
  })

  describe('actions', () => {
    it('confirms and cancels as the signed-in student', async () => {
      await expect(controller.confirmAction('a1', {}, SESSION)).resolves.toEqual({
        id: 'a1',
        status: 'CONFIRMED',
      })
      await expect(controller.cancelAction('a1', SESSION)).resolves.toEqual({
        id: 'a1',
        status: 'CANCELLED',
      })
      expect(service.confirmAction).toHaveBeenCalledWith('a1', USER, undefined)
      expect(service.cancelAction).toHaveBeenCalledWith('a1', USER)
    })

    it('passes the student’s card edits on with the confirm', async () => {
      await controller.confirmAction('a1', { edits: { body: 'Thanks a lot!' } }, SESSION)
      expect(service.confirmAction).toHaveBeenCalledWith('a1', USER, { body: 'Thanks a lot!' })
    })

    it('lists a conversation’s surfaces', async () => {
      await controller.listSurfaces('c1', SESSION)
      expect(service.listSurfaces).toHaveBeenCalledWith('c1', USER)
    })

    it('lists a conversation’s actions', async () => {
      await controller.listActions('c1', SESSION)
      expect(service.listActions).toHaveBeenCalledWith('c1', USER)
    })
  })
})
