import { Test, TestingModule } from '@nestjs/testing'
import { INestApplication, Logger } from '@nestjs/common'
import { IoAdapter } from '@nestjs/platform-socket.io'
import { io, Socket as ClientSocket } from 'socket.io-client'
import { StorageService } from '@/modules/storage/storage.service'
import { CollabGateway } from './collab.gateway'
import { CollabRoomService } from './collab.room.service'
import { CollabRepository } from './collab.repository'

// Mock auth so tests don't hit the DB. A token with "anon" in it is an anonymous visitor.
jest.mock('@/auth/auth.config', () => ({
  auth: {
    api: {
      getSession: jest.fn((opts: { headers: Headers }) => {
        const cookie = opts.headers.get('cookie') ?? ''
        if (cookie.includes('better-auth.session_token=valid')) {
          // Derive a unique user id from the token suffix so clients can be distinguished
          const match = cookie.match(/better-auth\.session_token=([^\s;]+)/)
          const token = match ? match[1] : 'valid'
          return Promise.resolve({
            user: { id: `user-${token}`, name: 'Test User', isAnonymous: token.includes('anon') },
            session: { id: `sess-${token}` },
          })
        }
        return Promise.resolve(null)
      }),
    },
  },
}))

jest.setTimeout(15000)

const FILE = { fileId: 'file-1', key: 'boards/file-1.bin', mimeType: 'image/png' }

describe('CollabGateway (integration)', () => {
  let app: INestApplication
  let port: number
  let activeClients: ClientSocket[] = []

  const mockRepository = {
    findBySlug: jest.fn((slug: string) => {
      // Any slug with a known prefix is a board, so each test can use a room of its own.
      if (slug.startsWith('viewonly-room-')) {
        return Promise.resolve({ id: '1', slug, visibility: 'VIEW_ONLY', ownerId: 'owner' })
      }
      if (
        slug.startsWith('relay-room-') ||
        slug.startsWith('state-room-') ||
        slug.startsWith('isolation-room-') ||
        slug.startsWith('order-room-') ||
        slug.startsWith('file-room-')
      ) {
        return Promise.resolve({ id: '1', slug, visibility: 'OPEN', ownerId: 'owner' })
      }
      return Promise.resolve(null)
    }),
    getSnapshot: jest.fn().mockResolvedValue(null),
    saveSnapshot: jest.fn().mockResolvedValue(undefined),
  }

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CollabGateway,
        CollabRoomService,
        { provide: CollabRepository, useValue: mockRepository },
        {
          provide: StorageService,
          useValue: {
            generatePresignedDownloadUrl: jest.fn(
              async (key: string) => `https://example.com/signed/${key}`,
            ),
          },
        },
      ],
    }).compile()

    app = module.createNestApplication()
    app.useWebSocketAdapter(new IoAdapter(app))
    await app.listen(0)

    const addr = app.getHttpServer().address()
    port = typeof addr === 'string' ? 0 : (addr as { port: number }).port
  })

  afterAll(async () => {
    await app.close()
    jest.restoreAllMocks()
  })

  afterEach(() => {
    for (const client of activeClients) {
      if (client.connected) {
        client.disconnect()
      }
    }
    activeClients = []
  })

  function connectClient(opts: { cookie?: string } = {}): ClientSocket {
    const client = io(`http://localhost:${port}/collab`, {
      transports: ['websocket'],
      extraHeaders: {
        cookie: opts.cookie ?? 'better-auth.session_token=valid-token',
      },
    })
    activeClients.push(client)
    return client
  }

  const as = (name: string) => connectClient({ cookie: `better-auth.session_token=valid-${name}` })

  function waitForEvent<T>(socket: ClientSocket, event: string, timeoutMs = 5000): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Timeout waiting for event "${event}" after ${timeoutMs}ms`))
      }, timeoutMs)

      socket.once(event, (data: T) => {
        clearTimeout(timer)
        resolve(data)
      })
    })
  }

  /** Joins a board and waits until the server has answered, returning what it sent. */
  async function join(client: ClientSocket, slug: string) {
    const joined = waitForEvent<{
      slug: string
      elements: { id: string; version?: number }[]
      files: { fileId: string; url: string }[]
    }>(client, 'room-joined')
    client.emit('join-room', slug)
    return joined
  }

  const settle = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms))

  it('relays a scene update to the others in the same board, and not back to the sender', async () => {
    const clientA = as('A')
    const clientB = as('B')
    await Promise.all([join(clientA, 'relay-room-1'), join(clientB, 'relay-room-1')])
    const echoed = jest.fn()
    clientA.on('scene-update', echoed)

    const received = waitForEvent(clientB, 'scene-update')
    clientA.emit('scene-update', [{ id: 'rect-1', version: 1, type: 'rectangle' }])

    await expect(received).resolves.toEqual([{ id: 'rect-1', version: 1, type: 'rectangle' }])
    await settle()
    expect(echoed).not.toHaveBeenCalled()
  })

  it('does not relay a scene update to a different board', async () => {
    const clientA = as('C')
    const clientB = as('D')
    await Promise.all([join(clientA, 'isolation-room-1'), join(clientB, 'isolation-room-2')])
    const listener = jest.fn()
    clientB.on('scene-update', listener)

    clientA.emit('scene-update', [{ id: 'secret', version: 1 }])
    await settle(500)

    expect(listener).not.toHaveBeenCalled()
  })

  it('gives someone who joins later the board as it stands', async () => {
    const clientA = as('E')
    await join(clientA, 'state-room-1')
    clientA.emit('scene-update', [
      { id: 'a', version: 1 },
      { id: 'b', version: 4 },
    ])
    await settle(150)

    const late = await join(as('F'), 'state-room-1')

    expect(late.slug).toBe('state-room-1')
    expect(late.elements).toEqual([
      { id: 'a', version: 1 },
      { id: 'b', version: 4 },
    ])
  })

  it('keeps the newest version of an element when updates arrive out of order', async () => {
    const clientA = as('G')
    await join(clientA, 'order-room-1')
    clientA.emit('scene-update', [{ id: 'a', version: 5, text: 'new' }])
    clientA.emit('scene-update', [{ id: 'a', version: 2, text: 'old' }])
    await settle(150)

    const late = await join(as('H'), 'order-room-1')

    expect(late.elements).toEqual([{ id: 'a', version: 5, text: 'new' }])
  })

  it('relays an added file to the others as a link, and lists it for later joiners', async () => {
    const clientA = as('I')
    const clientB = as('J')
    await Promise.all([join(clientA, 'file-room-1'), join(clientB, 'file-room-1')])

    const received = waitForEvent<{ fileId: string; url: string }>(clientB, 'file-added')
    clientA.emit('file-added', FILE)

    await expect(received).resolves.toEqual({
      ...FILE,
      url: 'https://example.com/signed/boards/file-1.bin',
    })
    await settle(150)
    const late = await join(as('K'), 'file-room-1')
    expect(late.files).toEqual([{ ...FILE, url: 'https://example.com/signed/boards/file-1.bin' }])
  })

  it('refuses a file with no key, so nothing half-formed is shared', async () => {
    const clientA = as('L')
    const clientB = as('M')
    await Promise.all([join(clientA, 'file-room-2'), join(clientB, 'file-room-2')])
    const listener = jest.fn()
    clientB.on('file-added', listener)

    clientA.emit('file-added', { fileId: 'f', mimeType: 'image/png' })
    await settle()

    expect(listener).not.toHaveBeenCalled()
  })

  it('lets a visitor watch a VIEW_ONLY board but not change it', async () => {
    const owner = as('N')
    const visitor = connectClient({ cookie: 'better-auth.session_token=valid-anon-O' })
    await Promise.all([join(owner, 'viewonly-room-1'), join(visitor, 'viewonly-room-1')])
    const listener = jest.fn()
    owner.on('scene-update', listener)

    visitor.emit('scene-update', [{ id: 'graffiti', version: 1 }])
    visitor.emit('file-added', FILE)
    await settle(500)

    // Not relayed, and not kept for whoever joins next.
    expect(listener).not.toHaveBeenCalled()
    const late = await join(as('P'), 'viewonly-room-1')
    expect(late.elements).toEqual([])
    expect(late.files).toEqual([])
  })

  it('still lets a visitor see what the owner draws on a VIEW_ONLY board', async () => {
    const owner = as('Q')
    const visitor = connectClient({ cookie: 'better-auth.session_token=valid-anon-R' })
    await Promise.all([join(owner, 'viewonly-room-2'), join(visitor, 'viewonly-room-2')])

    const received = waitForEvent(visitor, 'scene-update')
    owner.emit('scene-update', [{ id: 'diagram', version: 1 }])

    await expect(received).resolves.toEqual([{ id: 'diagram', version: 1 }])
  })

  it('answers "Room not found" for a board that does not exist', async () => {
    const client = as('S')
    const failed = waitForEvent<{ message: string }>(client, 'error')

    client.emit('join-room', 'no-such-board')

    await expect(failed).resolves.toEqual({ message: 'Room not found' })
  })

  it('tells the others when someone leaves', async () => {
    const clientA = as('T')
    const clientB = as('U')
    await Promise.all([join(clientA, 'relay-room-2'), join(clientB, 'relay-room-2')])

    const left = waitForEvent<{ socketId: string }>(clientB, 'participant-left')
    const leaverId = clientA.id
    clientA.disconnect()

    await expect(left).resolves.toEqual({ socketId: leaverId })
  })

  it('rejects connection without valid session cookie', async () => {
    const unauthClient = connectClient({ cookie: '' })

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout: expected connect_error')), 5000)

      unauthClient.on('connect_error', (err: Error) => {
        clearTimeout(timer)
        expect(err.message).toContain('Unauthorized')
        expect(unauthClient.connected).toBe(false)
        resolve()
      })

      unauthClient.on('connect', () => {
        clearTimeout(timer)
        reject(new Error('Expected connection to be rejected but it connected'))
      })
    })
  })
})
