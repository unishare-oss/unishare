import { Logger } from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { StorageService } from '@/modules/storage/storage.service'
import { CollabGateway } from './collab.gateway'
import { CollabRoomService } from './collab.room.service'
import { CollabRepository } from './collab.repository'

// Mock auth so gateway tests don't hit the DB
jest.mock('@/auth/auth.config', () => ({
  auth: {
    api: {
      getSession: jest.fn(),
    },
  },
}))

const FILE = { fileId: 'f1', key: 'boards/f1.bin', mimeType: 'image/png' }

describe('CollabGateway', () => {
  let gateway: CollabGateway
  let roomService: {
    getOrLoadRoom: jest.Mock
    mergeElements: jest.Mock
    registerFile: jest.Mock
    registerSocket: jest.Mock
    removeSocket: jest.Mock
    getRoomForSocket: jest.Mock
    resetIdleTimer: jest.Mock
  }
  let collabRepository: { findBySlug: jest.Mock }
  let storage: { generatePresignedDownloadUrl: jest.Mock }
  let mockServerEmit: jest.Mock
  let mockFetchSockets: jest.Mock

  const makeSocket = (
    id = 'socket-1',
    userId = 'user-1',
    userName = 'Test User',
    isAnonymous = false,
  ) => ({
    id,
    join: jest.fn().mockResolvedValue(undefined),
    emit: jest.fn(),
    to: jest.fn().mockReturnValue({ emit: jest.fn() }),
    data: {
      user: { id: userId, name: userName, isAnonymous },
      colorIndex: undefined as number | undefined,
      name: undefined as string | undefined,
      isViewOnly: undefined as boolean | undefined,
      ownerId: undefined as string | undefined,
    },
  })

  /** What `server.in(slug).fetchSockets()` returns: the sockets in a room. */
  const roomHas = (...sockets: { id: string; name: string; colorIndex: number }[]) =>
    mockFetchSockets.mockResolvedValue(
      sockets.map((s) => ({ id: s.id, data: { name: s.name, colorIndex: s.colorIndex } })),
    )

  beforeEach(async () => {
    jest.clearAllMocks()
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)

    roomService = {
      getOrLoadRoom: jest.fn().mockResolvedValue({ elements: [], files: [] }),
      mergeElements: jest.fn(),
      registerFile: jest.fn(),
      registerSocket: jest.fn(),
      removeSocket: jest.fn(),
      getRoomForSocket: jest.fn(),
      resetIdleTimer: jest.fn(),
    }
    collabRepository = { findBySlug: jest.fn() }
    storage = {
      generatePresignedDownloadUrl: jest.fn(async (key: string) => `https://example.com/${key}`),
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CollabGateway,
        { provide: CollabRoomService, useValue: roomService },
        { provide: CollabRepository, useValue: collabRepository },
        { provide: StorageService, useValue: storage },
      ],
    }).compile()

    gateway = module.get<CollabGateway>(CollabGateway)

    mockServerEmit = jest.fn()
    mockFetchSockets = jest.fn().mockResolvedValue([])
    ;(gateway as any).server = {
      in: jest.fn().mockReturnValue({ fetchSockets: mockFetchSockets }),
      to: jest.fn().mockReturnValue({ emit: mockServerEmit }),
    }
  })

  afterEach(() => jest.restoreAllMocks())

  describe('handleJoinRoom', () => {
    const open = (extra: Record<string, unknown> = {}) =>
      collabRepository.findBySlug.mockResolvedValue({
        id: 'room-1',
        slug: 'test-slug',
        visibility: 'OPEN',
        ownerId: 'owner-1',
        ...extra,
      })

    it('joins the room and sends the board as it stands, with each file as a fetchable link', async () => {
      open()
      roomService.getOrLoadRoom.mockResolvedValue({
        elements: [{ id: 'a', version: 2 }],
        files: [FILE],
      })
      const client = makeSocket()

      await gateway.handleJoinRoom(client as never, 'test-slug')

      expect(client.join).toHaveBeenCalledWith('test-slug')
      expect(roomService.registerSocket).toHaveBeenCalledWith('socket-1', 'test-slug')
      expect(storage.generatePresignedDownloadUrl).toHaveBeenCalledWith('boards/f1.bin')
      expect(client.emit).toHaveBeenCalledWith('room-joined', {
        slug: 'test-slug',
        elements: [{ id: 'a', version: 2 }],
        files: [{ ...FILE, url: 'https://example.com/boards/f1.bin' }],
      })
    })

    it('answers "Room not found", and does not join, for a slug that has no board', async () => {
      collabRepository.findBySlug.mockResolvedValue(null)
      const client = makeSocket()

      await gateway.handleJoinRoom(client as never, 'nonexistent')

      expect(client.emit).toHaveBeenCalledWith('error', { message: 'Room not found' })
      expect(client.join).not.toHaveBeenCalled()
      expect(roomService.registerSocket).not.toHaveBeenCalled()
    })

    it('sends the joiner the participant list, and tells the others about the joiner', async () => {
      open()
      const client = makeSocket('socket-new', 'user-new', 'New User')
      const toEmit = jest.fn()
      client.to.mockReturnValue({ emit: toEmit })
      roomHas(
        { id: 'socket-new', name: 'New User', colorIndex: 1 },
        { id: 'socket-existing', name: 'Existing User', colorIndex: 3 },
      )

      await gateway.handleJoinRoom(client as never, 'test-slug')

      expect(client.emit).toHaveBeenCalledWith('participant-list', [
        { socketId: 'socket-new', name: 'New User', colorIndex: 1 },
        { socketId: 'socket-existing', name: 'Existing User', colorIndex: 3 },
      ])
      expect(client.to).toHaveBeenCalledWith('test-slug')
      expect(toEmit).toHaveBeenCalledWith('participant-joined', {
        socketId: 'socket-new',
        name: 'New User',
        colorIndex: expect.any(Number),
      })
    })

    it('gives a student a name and a cursor colour from their account', async () => {
      open()
      const client = makeSocket('socket-1', 'user-abc', 'Alice')

      await gateway.handleJoinRoom(client as never, 'test-slug')

      expect(client.data.name).toBe('Alice')
      expect(client.data.colorIndex).toBeGreaterThanOrEqual(0)
      expect(client.data.colorIndex).toBeLessThan(10)
      expect(client.data.ownerId).toBe('owner-1')
    })

    it('gives the same person the same colour every time, and spreads people across colours', async () => {
      open()
      const colourOf = async (userId: string) => {
        const client = makeSocket('s', userId, 'n')
        await gateway.handleJoinRoom(client as never, 'test-slug')
        return client.data.colorIndex
      }

      expect(await colourOf('user-abc')).toBe(await colourOf('user-abc'))
      const seen = new Set(await Promise.all(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(colourOf)))
      expect(seen.size).toBeGreaterThan(1)
    })

    it('makes an anonymous visitor view-only on a VIEW_ONLY board', async () => {
      open({ visibility: 'VIEW_ONLY' })
      const client = makeSocket('socket-1', 'user-anon', 'GuestPanda', true)

      await gateway.handleJoinRoom(client as never, 'test-slug')

      expect(client.data.isViewOnly).toBe(true)
      expect(client.join).toHaveBeenCalledWith('test-slug')
    })

    it('lets a signed-in student edit a VIEW_ONLY board', async () => {
      open({ visibility: 'VIEW_ONLY' })
      const client = makeSocket('socket-1', 'user-auth', 'AuthUser', false)

      await gateway.handleJoinRoom(client as never, 'test-slug')

      expect(client.data.isViewOnly).toBe(false)
    })

    it('refuses an anonymous visitor on a PRIVATE board', async () => {
      open({ visibility: 'PRIVATE' })
      const client = makeSocket('socket-1', 'user-anon', 'GuestFox', true)

      await gateway.handleJoinRoom(client as never, 'test-slug')

      expect(client.emit).toHaveBeenCalledWith('error', { message: 'Room is private' })
      expect(client.join).not.toHaveBeenCalled()
      expect(roomService.registerSocket).not.toHaveBeenCalled()
      expect(roomService.getOrLoadRoom).not.toHaveBeenCalled()
    })

    it('lets a signed-in student into a PRIVATE board, able to edit', async () => {
      open({ visibility: 'PRIVATE' })
      const client = makeSocket('socket-1', 'user-auth', 'AuthUser', false)

      await gateway.handleJoinRoom(client as never, 'test-slug')

      expect(client.join).toHaveBeenCalledWith('test-slug')
      expect(client.data.isViewOnly).toBe(false)
    })

    it('lets anyone edit an OPEN board', async () => {
      open()
      const client = makeSocket('socket-1', 'user-anon', 'GuestOwl', true)

      await gateway.handleJoinRoom(client as never, 'test-slug')

      expect(client.data.isViewOnly).toBe(false)
    })
  })

  describe('notifyVisibilityChanged', () => {
    const remote = (isAnonymous: boolean) => ({
      data: { user: { isAnonymous } } as Record<string, unknown>,
      emit: jest.fn(),
      disconnect: jest.fn(),
    })

    it('sends anonymous visitors out when a board becomes PRIVATE, and keeps signed-in students', async () => {
      const guest = remote(true)
      const student = remote(false)
      mockFetchSockets.mockResolvedValue([guest, student])

      await gateway.notifyVisibilityChanged('test-slug', 'PRIVATE')

      expect(guest.emit).toHaveBeenCalledWith('room-access-revoked', {
        reason: 'Room is now private',
      })
      expect(guest.disconnect).toHaveBeenCalled()
      expect(student.disconnect).not.toHaveBeenCalled()
      expect(student.emit).toHaveBeenCalledWith('room-settings-changed', {
        visibility: 'PRIVATE',
        isViewOnly: false,
      })
    })

    it('turns anonymous visitors view-only when a board becomes VIEW_ONLY, and leaves students able to edit', async () => {
      const guest = remote(true)
      const student = remote(false)
      mockFetchSockets.mockResolvedValue([guest, student])

      await gateway.notifyVisibilityChanged('test-slug', 'VIEW_ONLY')

      expect(guest.data.isViewOnly).toBe(true)
      expect(guest.emit).toHaveBeenCalledWith('room-settings-changed', {
        visibility: 'VIEW_ONLY',
        isViewOnly: true,
      })
      expect(student.data.isViewOnly).toBe(false)
      expect(guest.disconnect).not.toHaveBeenCalled()
    })

    it('lets an anonymous visitor edit again when a board is opened up', async () => {
      const guest = remote(true)
      guest.data.isViewOnly = true
      mockFetchSockets.mockResolvedValue([guest])

      await gateway.notifyVisibilityChanged('test-slug', 'OPEN')

      expect(guest.data.isViewOnly).toBe(false)
      expect(guest.emit).toHaveBeenCalledWith('room-settings-changed', {
        visibility: 'OPEN',
        isViewOnly: false,
      })
    })
  })

  describe('handleCursorMove', () => {
    afterEach(() => jest.restoreAllMocks())

    it('relays the cursor to the room with the sender’s socket id, and not back to the sender', () => {
      roomService.getRoomForSocket.mockReturnValue('test-slug')
      const client = makeSocket()
      const toEmit = jest.fn()
      client.to.mockReturnValue({ emit: toEmit })

      gateway.handleCursorMove(client as never, { x: 100, y: 200 })

      expect(client.to).toHaveBeenCalledWith('test-slug')
      expect(toEmit).toHaveBeenCalledWith('cursor-move', { socketId: 'socket-1', x: 100, y: 200 })
      expect(client.emit).not.toHaveBeenCalled()
    })

    it('does nothing for a socket that is not in a room', () => {
      roomService.getRoomForSocket.mockReturnValue(undefined)
      const client = makeSocket()

      gateway.handleCursorMove(client as never, { x: 10, y: 20 })

      expect(client.to).not.toHaveBeenCalled()
    })

    it('drops moves that come faster than every 16 ms, per person', () => {
      roomService.getRoomForSocket.mockReturnValue('test-slug')
      const a = makeSocket('a')
      const b = makeSocket('b')
      const toA = jest.fn()
      const toB = jest.fn()
      a.to.mockReturnValue({ emit: toA })
      b.to.mockReturnValue({ emit: toB })
      const now = jest.spyOn(Date, 'now')

      now.mockReturnValue(1_000)
      gateway.handleCursorMove(a as never, { x: 1, y: 1 })
      now.mockReturnValue(1_010)
      gateway.handleCursorMove(a as never, { x: 2, y: 2 })
      // Someone else's moves are not held back by a's.
      gateway.handleCursorMove(b as never, { x: 3, y: 3 })
      now.mockReturnValue(1_016)
      gateway.handleCursorMove(a as never, { x: 4, y: 4 })

      expect(toA.mock.calls.map((c) => c[1].x)).toEqual([1, 4])
      expect(toB).toHaveBeenCalledTimes(1)
    })
  })

  describe('handleSceneUpdate', () => {
    const elements = [{ id: 'a', version: 2 }]

    it('keeps the elements, restarts the idle save and relays them to the others in the room', () => {
      roomService.getRoomForSocket.mockReturnValue('test-slug')
      const client = makeSocket()
      const toEmit = jest.fn()
      client.to.mockReturnValue({ emit: toEmit })

      gateway.handleSceneUpdate(client as never, elements)

      expect(roomService.mergeElements).toHaveBeenCalledWith('test-slug', elements)
      expect(roomService.resetIdleTimer).toHaveBeenCalledWith('test-slug')
      expect(client.to).toHaveBeenCalledWith('test-slug')
      expect(toEmit).toHaveBeenCalledWith('scene-update', elements)
      expect(client.emit).not.toHaveBeenCalled()
    })

    it('does nothing for a socket that is not in a room', () => {
      roomService.getRoomForSocket.mockReturnValue(undefined)
      const client = makeSocket()

      gateway.handleSceneUpdate(client as never, elements)

      expect(roomService.mergeElements).not.toHaveBeenCalled()
      expect(client.to).not.toHaveBeenCalled()
    })

    it('ignores a view-only visitor’s edits: nothing is kept and nothing is relayed', () => {
      roomService.getRoomForSocket.mockReturnValue('test-slug')
      const client = makeSocket()
      client.data.isViewOnly = true

      gateway.handleSceneUpdate(client as never, elements)

      expect(roomService.mergeElements).not.toHaveBeenCalled()
      expect(roomService.resetIdleTimer).not.toHaveBeenCalled()
      expect(client.to).not.toHaveBeenCalled()
    })
  })

  describe('handleFileAdded', () => {
    it('keeps the file for later joiners and sends the others a link to it', async () => {
      roomService.getRoomForSocket.mockReturnValue('test-slug')
      const client = makeSocket()
      const toEmit = jest.fn()
      client.to.mockReturnValue({ emit: toEmit })

      await gateway.handleFileAdded(client as never, FILE)

      expect(roomService.registerFile).toHaveBeenCalledWith('test-slug', FILE)
      expect(roomService.resetIdleTimer).toHaveBeenCalledWith('test-slug')
      expect(toEmit).toHaveBeenCalledWith('file-added', {
        ...FILE,
        url: 'https://example.com/boards/f1.bin',
      })
    })

    it.each([
      ['no file id', { key: 'k', mimeType: 'image/png' }],
      ['no key', { fileId: 'f', mimeType: 'image/png' }],
      ['no type', { fileId: 'f', key: 'k' }],
      ['nothing at all', undefined],
    ])('ignores a file with %s', async (_name, file) => {
      roomService.getRoomForSocket.mockReturnValue('test-slug')
      const client = makeSocket()

      await gateway.handleFileAdded(client as never, file as never)

      expect(roomService.registerFile).not.toHaveBeenCalled()
      expect(client.to).not.toHaveBeenCalled()
    })

    it('does nothing for a view-only visitor, or a socket that is not in a room', async () => {
      const viewer = makeSocket()
      viewer.data.isViewOnly = true
      roomService.getRoomForSocket.mockReturnValue('test-slug')
      await gateway.handleFileAdded(viewer as never, FILE)

      const stray = makeSocket('socket-2')
      roomService.getRoomForSocket.mockReturnValue(undefined)
      await gateway.handleFileAdded(stray as never, FILE)

      expect(roomService.registerFile).not.toHaveBeenCalled()
    })
  })

  describe('handleDisconnect', () => {
    it('removes the socket from its room', () => {
      const client = makeSocket('socket-99')

      gateway.handleDisconnect(client as never)

      expect(roomService.removeSocket).toHaveBeenCalledWith('socket-99')
    })

    it('tells the room the participant left, when the socket had a room', () => {
      roomService.getRoomForSocket.mockReturnValue('test-slug')
      const client = makeSocket('socket-99')

      gateway.handleDisconnect(client as never)

      expect((gateway as any).server.to).toHaveBeenCalledWith('test-slug')
      expect(mockServerEmit).toHaveBeenCalledWith('participant-left', { socketId: 'socket-99' })
    })

    it('tells nobody when the socket had no room', () => {
      roomService.getRoomForSocket.mockReturnValue(undefined)
      const client = makeSocket('socket-99')

      gateway.handleDisconnect(client as never)

      expect((gateway as any).server.to).not.toHaveBeenCalled()
    })

    it('forgets the sender’s cursor timing, so a reconnect is not throttled by the last session', () => {
      roomService.getRoomForSocket.mockReturnValue('test-slug')
      const toEmit = jest.fn()
      const first = makeSocket('socket-1')
      first.to.mockReturnValue({ emit: toEmit })
      const now = jest.spyOn(Date, 'now').mockReturnValue(5_000)

      gateway.handleCursorMove(first as never, { x: 1, y: 1 })
      gateway.handleDisconnect(first as never)
      // The same socket id, a few milliseconds later: it would be dropped if the old timing stayed.
      now.mockReturnValue(5_005)
      gateway.handleCursorMove(first as never, { x: 2, y: 2 })

      expect(toEmit).toHaveBeenCalledTimes(2)
    })
  })
})
