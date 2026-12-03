import { Logger } from '@nestjs/common'
import { CollabRoomService } from './collab.room.service'

const mockCollabRepository = {
  saveSnapshot: jest.fn().mockResolvedValue(undefined),
  getSnapshot: jest.fn().mockResolvedValue(null),
}

/** What the repository stores: a snapshot's JSON, as bytes. */
const bytes = (value: unknown) => new Uint8Array(Buffer.from(JSON.stringify(value), 'utf8'))
const saved = (call = 0) =>
  JSON.parse(
    Buffer.from(mockCollabRepository.saveSnapshot.mock.calls[call][1] as Uint8Array).toString(
      'utf8',
    ),
  ) as { elements: { id: string; version?: number }[]; files: unknown[] }

const FILE = { fileId: 'f1', key: 'boards/f1.bin', mimeType: 'image/png' }

describe('CollabRoomService', () => {
  let service: CollabRoomService
  const gcDelay = 15_000 // COLLAB_GC_DELAY_MS unset

  beforeEach(() => {
    jest.useFakeTimers()
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    mockCollabRepository.getSnapshot.mockResolvedValue(null)
    service = new CollabRoomService(mockCollabRepository as any)
  })

  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
    jest.clearAllMocks()
  })

  describe('getOrLoadRoom', () => {
    it('starts an empty room for a slug with no saved snapshot', async () => {
      await expect(service.getOrLoadRoom('room-1')).resolves.toEqual({ elements: [], files: [] })
      expect(service.hasRoom('room-1')).toBe(true)
    })

    it('keeps one room per slug, so a second call sees what the first left there', async () => {
      await service.getOrLoadRoom('room-1')
      service.mergeElements('room-1', [{ id: 'a', version: 1 }])

      const again = await service.getOrLoadRoom('room-1')

      expect(again.elements).toEqual([{ id: 'a', version: 1 }])
    })

    it('keeps rooms apart', async () => {
      await service.getOrLoadRoom('room-1')
      service.mergeElements('room-1', [{ id: 'a', version: 1 }])

      await expect(service.getOrLoadRoom('room-2')).resolves.toEqual({ elements: [], files: [] })
    })

    it('restores the elements and files of a saved snapshot', async () => {
      mockCollabRepository.getSnapshot.mockResolvedValueOnce(
        bytes({ elements: [{ id: 'a', version: 3 }], files: [FILE] }),
      )

      const room = await service.getOrLoadRoom('room-snap')

      expect(room).toEqual({ elements: [{ id: 'a', version: 3 }], files: [FILE] })
      expect(mockCollabRepository.getSnapshot).toHaveBeenCalledWith('room-snap')
    })

    it('reads a legacy snapshot, which was a bare list of elements', async () => {
      mockCollabRepository.getSnapshot.mockResolvedValueOnce(bytes([{ id: 'old', version: 1 }]))

      await expect(service.getOrLoadRoom('room-legacy')).resolves.toEqual({
        elements: [{ id: 'old', version: 1 }],
        files: [],
      })
    })

    it('skips elements with no usable id', async () => {
      mockCollabRepository.getSnapshot.mockResolvedValueOnce(
        bytes({ elements: [{ id: 'ok' }, { version: 1 }, { id: 7 }], files: [] }),
      )

      const { elements } = await service.getOrLoadRoom('room-ids')

      expect(elements.map((el) => el.id)).toEqual(['ok'])
    })

    it('starts empty, rather than failing the join, when a snapshot cannot be read', async () => {
      mockCollabRepository.getSnapshot.mockResolvedValueOnce(
        new Uint8Array(Buffer.from('not json', 'utf8')),
      )

      await expect(service.getOrLoadRoom('room-bad')).resolves.toEqual({ elements: [], files: [] })
    })

    it('does not read the database again for a room already in memory', async () => {
      await service.getOrLoadRoom('room-mem')
      mockCollabRepository.getSnapshot.mockClear()

      await service.getOrLoadRoom('room-mem')

      expect(mockCollabRepository.getSnapshot).not.toHaveBeenCalled()
    })
  })

  describe('mergeElements', () => {
    beforeEach(async () => {
      await service.getOrLoadRoom('room-1')
    })

    const ids = async () => (await service.getOrLoadRoom('room-1')).elements

    it('adds new elements and keeps the ones already there', async () => {
      service.mergeElements('room-1', [{ id: 'a', version: 1 }])
      service.mergeElements('room-1', [{ id: 'b', version: 1 }])

      expect((await ids()).map((el) => el.id)).toEqual(['a', 'b'])
    })

    it('keeps the newer version of an element, so a late or replayed update cannot undo a change', async () => {
      service.mergeElements('room-1', [{ id: 'a', version: 5, text: 'new' }])

      service.mergeElements('room-1', [{ id: 'a', version: 2, text: 'stale' }])

      expect(await ids()).toEqual([{ id: 'a', version: 5, text: 'new' }])
    })

    it('takes an update of the same version, and a newer one', async () => {
      service.mergeElements('room-1', [{ id: 'a', version: 2, text: 'one' }])
      service.mergeElements('room-1', [{ id: 'a', version: 2, text: 'two' }])
      expect(await ids()).toEqual([{ id: 'a', version: 2, text: 'two' }])

      service.mergeElements('room-1', [{ id: 'a', version: 3, text: 'three' }])
      expect(await ids()).toEqual([{ id: 'a', version: 3, text: 'three' }])
    })

    it('treats an element with no version as version 0', async () => {
      service.mergeElements('room-1', [{ id: 'a', version: 1 }])
      service.mergeElements('room-1', [{ id: 'a' }])

      expect(await ids()).toEqual([{ id: 'a', version: 1 }])
    })

    it('ignores elements with no usable id', async () => {
      service.mergeElements('room-1', [{ version: 1 }, { id: 5 }, { id: '', version: 1 }])

      expect(await ids()).toEqual([])
    })

    it('does nothing for a room that is not loaded', () => {
      expect(() => service.mergeElements('nowhere', [{ id: 'a' }])).not.toThrow()
      expect(service.hasRoom('nowhere')).toBe(false)
    })
  })

  describe('registerFile', () => {
    it('lists the file for anyone who joins later', async () => {
      await service.getOrLoadRoom('room-1')
      service.registerFile('room-1', FILE)

      expect((await service.getOrLoadRoom('room-1')).files).toEqual([FILE])
    })

    it('does nothing for a room that is not loaded', () => {
      expect(() => service.registerFile('nowhere', FILE)).not.toThrow()
    })
  })

  describe('registerSocket and getRoomForSocket', () => {
    it('returns the right slug after registerSocket', async () => {
      await service.getOrLoadRoom('room-1')
      service.registerSocket('socket-1', 'room-1')
      expect(service.getRoomForSocket('socket-1')).toBe('room-1')
    })

    it('returns undefined for an unknown socket', () => {
      expect(service.getRoomForSocket('unknown-socket')).toBeUndefined()
    })
  })

  describe('removeSocket', () => {
    it('clears the socket-to-room mapping', async () => {
      await service.getOrLoadRoom('room-1')
      service.registerSocket('socket-1', 'room-1')
      service.removeSocket('socket-1')
      expect(service.getRoomForSocket('socket-1')).toBeUndefined()
    })

    it('does nothing for an unknown socket', () => {
      expect(() => service.removeSocket('nonexistent-socket')).not.toThrow()
    })

    it('saves the room at once, and removes it after the delay, when the last socket leaves', async () => {
      await service.getOrLoadRoom('room-1')
      service.mergeElements('room-1', [{ id: 'a', version: 1 }])
      service.registerSocket('socket-1', 'room-1')

      service.removeSocket('socket-1')
      await jest.advanceTimersByTimeAsync(0)

      expect(saved().elements).toEqual([{ id: 'a', version: 1 }])
      expect(service.hasRoom('room-1')).toBe(true)

      await jest.advanceTimersByTimeAsync(gcDelay - 1)
      expect(service.hasRoom('room-1')).toBe(true)
      await jest.advanceTimersByTimeAsync(1)
      expect(service.hasRoom('room-1')).toBe(false)
    })

    it('keeps the room, and saves nothing, while other sockets remain', async () => {
      await service.getOrLoadRoom('room-1')
      service.registerSocket('socket-1', 'room-1')
      service.registerSocket('socket-2', 'room-1')

      service.removeSocket('socket-1')
      await jest.advanceTimersByTimeAsync(gcDelay * 4)

      expect(service.hasRoom('room-1')).toBe(true)
      expect(mockCollabRepository.saveSnapshot).not.toHaveBeenCalled()
    })

    it('uses COLLAB_GC_DELAY_MS for the delay when it is set', async () => {
      process.env.COLLAB_GC_DELAY_MS = '1000'
      try {
        const quick = new CollabRoomService(mockCollabRepository as any)
        await quick.getOrLoadRoom('room-1')
        quick.registerSocket('socket-1', 'room-1')
        quick.removeSocket('socket-1')

        await jest.advanceTimersByTimeAsync(1000)

        expect(quick.hasRoom('room-1')).toBe(false)
      } finally {
        delete process.env.COLLAB_GC_DELAY_MS
      }
    })
  })

  describe('GC timer cancellation', () => {
    it('cancels the removal when a new socket registers before it fires', async () => {
      await service.getOrLoadRoom('room-1')
      service.registerSocket('socket-1', 'room-1')
      service.removeSocket('socket-1')

      service.registerSocket('socket-2', 'room-1')
      await jest.advanceTimersByTimeAsync(gcDelay * 4)

      expect(service.hasRoom('room-1')).toBe(true)
    })
  })

  describe('hasRoom and getSocketCount', () => {
    it('is false for a room that was never created', () => {
      expect(service.hasRoom('nonexistent')).toBe(false)
    })

    it('counts the sockets in a room', async () => {
      await service.getOrLoadRoom('room-1')
      service.registerSocket('socket-1', 'room-1')
      service.registerSocket('socket-2', 'room-1')
      expect(service.getSocketCount('room-1')).toBe(2)
    })

    it('counts one less after removeSocket', async () => {
      await service.getOrLoadRoom('room-1')
      service.registerSocket('socket-1', 'room-1')
      service.registerSocket('socket-2', 'room-1')
      service.removeSocket('socket-1')
      expect(service.getSocketCount('room-1')).toBe(1)
    })
  })

  describe('resetIdleTimer', () => {
    it('saves a snapshot after 30 seconds of quiet', async () => {
      await service.getOrLoadRoom('room-idle')
      service.mergeElements('room-idle', [{ id: 'a', version: 1 }])
      service.registerSocket('s1', 'room-idle')
      service.resetIdleTimer('room-idle')

      await jest.advanceTimersByTimeAsync(30_000)

      expect(mockCollabRepository.saveSnapshot).toHaveBeenCalledWith(
        'room-idle',
        expect.any(Uint8Array),
      )
      expect(saved().elements).toEqual([{ id: 'a', version: 1 }])
    })

    it('starts the wait over on each call, so a busy board is saved once it goes quiet', async () => {
      await service.getOrLoadRoom('room-reset')
      service.registerSocket('s1', 'room-reset')

      service.resetIdleTimer('room-reset')
      await jest.advanceTimersByTimeAsync(15_000)
      service.resetIdleTimer('room-reset')
      await jest.advanceTimersByTimeAsync(15_000)

      expect(mockCollabRepository.saveSnapshot).not.toHaveBeenCalled()

      await jest.advanceTimersByTimeAsync(15_000)
      expect(mockCollabRepository.saveSnapshot).toHaveBeenCalledTimes(1)
    })

    it('does nothing for a room that is not loaded', async () => {
      service.resetIdleTimer('nowhere')
      await jest.advanceTimersByTimeAsync(60_000)
      expect(mockCollabRepository.saveSnapshot).not.toHaveBeenCalled()
    })
  })

  describe('flushSnapshot', () => {
    it('saves now, with the files too, and cancels the pending idle save', async () => {
      await service.getOrLoadRoom('room-flush')
      service.mergeElements('room-flush', [{ id: 'a', version: 1 }])
      service.registerFile('room-flush', FILE)
      service.registerSocket('s1', 'room-flush')
      service.resetIdleTimer('room-flush')

      await service.flushSnapshot('room-flush')

      expect(saved()).toEqual({ elements: [{ id: 'a', version: 1 }], files: [FILE] })

      mockCollabRepository.saveSnapshot.mockClear()
      await jest.advanceTimersByTimeAsync(30_000)
      expect(mockCollabRepository.saveSnapshot).not.toHaveBeenCalled()
    })

    it('saves what a later join restores', async () => {
      await service.getOrLoadRoom('room-trip')
      service.mergeElements('room-trip', [{ id: 'a', version: 2 }])
      service.registerFile('room-trip', FILE)
      await service.flushSnapshot('room-trip')
      const written = mockCollabRepository.saveSnapshot.mock.calls[0][1]

      mockCollabRepository.getSnapshot.mockResolvedValueOnce(written)
      const fresh = new CollabRoomService(mockCollabRepository as any)

      await expect(fresh.getOrLoadRoom('room-trip')).resolves.toEqual({
        elements: [{ id: 'a', version: 2 }],
        files: [FILE],
      })
    })

    it('does nothing for a room that is not loaded', async () => {
      await service.flushSnapshot('nowhere')
      expect(mockCollabRepository.saveSnapshot).not.toHaveBeenCalled()
    })

    it('does not throw when the save fails, so a database error cannot break a disconnect', async () => {
      mockCollabRepository.saveSnapshot.mockRejectedValueOnce(new Error('db down'))
      await service.getOrLoadRoom('room-fail')

      await expect(service.flushSnapshot('room-fail')).resolves.toBeUndefined()
    })
  })
})
