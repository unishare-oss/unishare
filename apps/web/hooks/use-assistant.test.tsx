import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, type ReactNode } from 'react'
import { ApiError } from '@/src/lib/api/fetcher'
import type { AssistantStreamEvent } from '@/src/lib/api/assistant-stream'
import { useAssistant } from '@/hooks/use-assistant'

const mocks = vi.hoisted(() => ({
  events: [] as unknown[],
  streamError: null as Error | null,
  stream: vi.fn(),
  create: vi.fn(),
  getMessages: vi.fn(),
  listActions: vi.fn(),
  listSurfaces: vi.fn(),
  confirm: vi.fn(),
  cancel: vi.fn(),
  remove: vi.fn(),
  rename: vi.fn(),
  statusHook: vi.fn(),
  listHook: vi.fn(),
}))

vi.mock('@/src/lib/api/assistant-stream', () => ({
  streamAssistantMessage: (...args: unknown[]) => {
    mocks.stream(...args)
    return (async function* () {
      for (const event of mocks.events) {
        // A test can hold the stream here to look at the hook while a function is still running.
        if (event && typeof event === 'object' && '__pause' in event) {
          await (event as { __pause: Promise<void> }).__pause
          continue
        }
        yield event as AssistantStreamEvent
      }
      if (mocks.streamError) throw mocks.streamError
    })()
  },
}))
vi.mock('@/src/lib/api/generated/assistant/assistant', () => ({
  getAssistantControllerStatusQueryKey: () => ['/api/assistant/status'],
  getAssistantControllerListConversationsQueryKey: () => ['/api/assistant/conversations'],
  // The real hooks run `select` on the response, so the mocks do too.
  useAssistantControllerStatus: (options: { query: { select: (r: unknown) => unknown } }) => {
    mocks.statusHook(options)
    return { data: options.query.select({ data: { enabled: true, remainingToday: 42 } }) }
  },
  useAssistantControllerListConversations: (options: {
    query: { select: (r: unknown) => unknown }
  }) => {
    mocks.listHook(options)
    return {
      data: options.query.select({
        data: [{ id: 'c9', title: 'Older chat', updatedAt: '2026-11-29T10:00:00Z' }],
      }),
    }
  },
  assistantControllerCreateConversation: mocks.create,
  assistantControllerGetMessages: mocks.getMessages,
  assistantControllerListActions: mocks.listActions,
  assistantControllerListSurfaces: mocks.listSurfaces,
  assistantControllerConfirmAction: mocks.confirm,
  assistantControllerCancelAction: mocks.cancel,
  assistantControllerRemove: mocks.remove,
  assistantControllerRename: mocks.rename,
}))

// Node 26's own localStorage can shadow jsdom's, so the test brings a plain one.
const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
  clear: () => store.clear(),
})

function setup(active = true) {
  const client = new QueryClient()
  // StrictMode, as in the app: React runs state updaters twice there, which must not matter.
  const wrapper = ({ children }: { children: ReactNode }) => (
    <StrictMode>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </StrictMode>
  )
  return renderHook(() => useAssistant({ active }), { wrapper })
}

describe('useAssistant', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    mocks.events = []
    mocks.streamError = null
    mocks.create.mockResolvedValue({ data: { id: 'c1', title: 'New chat' } })
    mocks.listActions.mockResolvedValue({ data: [] })
    mocks.listSurfaces.mockResolvedValue({ data: [] })
  })

  it('starts a conversation on the first message and sends the page with it', async () => {
    mocks.events = [{ type: 'done', messageId: 'm1' }]
    const { result } = setup()

    await act(() => result.current.send('Explain this', { route: '/posts/p1', postId: 'p1' }))

    expect(mocks.create).toHaveBeenCalledTimes(1)
    expect(mocks.stream).toHaveBeenCalledWith(
      'c1',
      'Explain this',
      { route: '/posts/p1', postId: 'p1' },
      expect.any(AbortSignal),
    )
    expect(result.current.conversationId).toBe('c1')
  })

  it('builds the reply from the stream, with its steps and sources', async () => {
    mocks.events = [
      { type: 'tool_call', name: 'get_post', label: 'Reading this note…' },
      { type: 'text', delta: 'Convert it ' },
      { type: 'text', delta: 'first.' },
      { type: 'sources', posts: [{ id: 'p1', title: 'Week 1' }] },
      { type: 'done', messageId: 'm1' },
    ]
    const { result } = setup()

    await act(() => result.current.send('Why does "5" + 1 fail?', null))

    expect(result.current.messages).toEqual([
      expect.objectContaining({ role: 'user', content: 'Why does "5" + 1 fail?' }),
      expect.objectContaining({
        role: 'assistant',
        content: 'Convert it first.',
        steps: ['Reading this note…'],
        sources: [{ id: 'p1', title: 'Week 1' }],
      }),
    ])
    expect(result.current.isPending).toBe(false)
  })

  describe('a surface being made', () => {
    const SURFACE = { type: 'surface', id: 's1', kind: 'practice_quiz', messages: [], answers: [] }

    /**
     * Starts a send whose stream holds at each 'hold:N' until `release(N)`, so the hook can be
     * looked at while a function is still running. `finish` lets everything through and waits.
     */
    function sendHeldAt(events: unknown[]) {
      const gates = new Map<number, { promise: Promise<void>; open: () => void }>()
      const gate = (n: number) => {
        if (!gates.has(n)) {
          let open: () => void = () => undefined
          gates.set(n, { promise: new Promise<void>((resolve) => (open = resolve)), open })
        }
        return gates.get(n)!
      }
      mocks.events = events.map((event) =>
        typeof event === 'string' ? { __pause: gate(Number(event.split(':')[1])).promise } : event,
      )
      const { result } = setup()
      let sending: Promise<void> = Promise.resolve()
      act(() => {
        sending = result.current.send('Quiz me', null)
      })
      return {
        result,
        release: (n: number) => act(async () => gate(n).open()),
        finish: () =>
          act(async () => {
            for (const { open } of gates.values()) open()
            await sending
          }),
      }
    }

    it.each([
      ['practice_quiz', 'practice_quiz'],
      ['show_flashcards', 'flashcards'],
    ])('knows %s is writing a %s until it is drawn', async (name, kind) => {
      const held = sendHeldAt([
        { type: 'tool_call', name, label: 'Writing…' },
        'hold:1',
        { ...SURFACE, kind },
        { type: 'done', messageId: 'm1' },
      ])

      await waitFor(() => expect(held.result.current.building).toBe(kind))
      await held.finish()

      expect(held.result.current.building).toBeNull()
      expect(held.result.current.surfaces).toHaveLength(1)
    })

    it('does not wait on a function that makes nothing to draw', async () => {
      const held = sendHeldAt([
        { type: 'tool_call', name: 'search_posts', label: 'Searching posts…' },
        'hold:1',
        { type: 'done', messageId: 'm1' },
      ])
      await waitFor(() => expect(held.result.current.messages.at(-1)?.steps).toHaveLength(1))
      expect(held.result.current.building).toBeNull()
      await held.finish()
    })

    it('stops waiting as soon as Noto goes on, as when the function failed', async () => {
      const held = sendHeldAt([
        { type: 'tool_call', name: 'practice_quiz', label: 'Writing…' },
        'hold:1',
        { type: 'text', delta: 'I could not make questions just now.' },
        'hold:2',
        { type: 'done', messageId: 'm1' },
      ])
      await waitFor(() => expect(held.result.current.building).toBe('practice_quiz'))

      await held.release(1)

      // The reply is still being written (held at 2), but nothing is being made any more.
      await waitFor(() => expect(held.result.current.messages.at(-1)?.content).toMatch(/could not/))
      expect(held.result.current.isPending).toBe(true)
      expect(held.result.current.building).toBeNull()
      await held.finish()
      expect(held.result.current.surfaces).toEqual([])
    })

    it('stops waiting when the stream fails', async () => {
      mocks.streamError = new ApiError('The Assistant is busy', 503)
      mocks.events = [{ type: 'tool_call', name: 'show_flashcards', label: 'Making flashcards…' }]
      const { result } = setup()

      await act(() => result.current.send('Flashcards', null))

      expect(result.current.building).toBeNull()
      expect(result.current.isPending).toBe(false)
    })

    it('is not cleared by an older reply ending while a newer one is still writing', async () => {
      const gate = () => {
        let open: () => void = () => undefined
        const promise = new Promise<void>((resolve) => (open = resolve))
        return { promise, open }
      }
      const older = gate()
      const newer = gate()
      mocks.events = [
        { type: 'tool_call', name: 'practice_quiz', label: 'Writing…' },
        { __pause: older.promise },
      ]
      const { result } = setup()
      let first: Promise<void> = Promise.resolve()
      act(() => {
        first = result.current.send('Quiz me', null)
      })
      await waitFor(() => expect(result.current.building).toBe('practice_quiz'))

      mocks.events = [
        { type: 'tool_call', name: 'show_flashcards', label: 'Making flashcards…' },
        { __pause: newer.promise },
      ]
      let second: Promise<void> = Promise.resolve()
      act(() => {
        second = result.current.send('And flashcards', null)
      })
      await waitFor(() => expect(result.current.building).toBe('flashcards'))

      // The older reply ends. The newer one is still being written, so its placeholder stays.
      await act(async () => {
        older.open()
        await first
      })
      expect(result.current.building).toBe('flashcards')
      expect(result.current.isPending).toBe(true)

      await act(async () => {
        newer.open()
        await second
      })
      expect(result.current.building).toBeNull()
      expect(result.current.isPending).toBe(false)
    })

    it('forgets it when another chat is opened', async () => {
      const held = sendHeldAt([
        { type: 'tool_call', name: 'practice_quiz', label: 'Writing…' },
        'hold:1',
      ])
      await waitFor(() => expect(held.result.current.building).toBe('practice_quiz'))

      act(() => held.result.current.newChat())

      expect(held.result.current.building).toBeNull()
      await held.finish()
    })
  })

  describe('the icon on a confirm button', () => {
    it('comes through with a card Noto proposes', async () => {
      mocks.events = [
        {
          type: 'action',
          id: 'a1',
          summary: 'React Love to Week 1',
          confirmLabel: 'React Love',
          confirmIcon: 'reaction:LOVE',
          editable: [],
        },
        { type: 'done', messageId: 'm1' },
      ]
      const { result } = setup()

      await act(() => result.current.send('React love', null))

      expect(result.current.pendingActions[0]).toMatchObject({
        confirmLabel: 'React Love',
        confirmIcon: 'reaction:LOVE',
      })
    })

    it('comes back with a waiting card when the chat is reopened', async () => {
      mocks.getMessages.mockResolvedValue({ data: [] })
      mocks.listActions.mockResolvedValue({
        data: [
          {
            id: 'a1',
            tool: 'react_to_post',
            summary: 'React Love to Week 1',
            confirmLabel: 'React Love',
            confirmIcon: 'reaction:LOVE',
            editable: [],
            status: 'PENDING',
            createdAt: '2026-11-30T10:00:03Z',
          },
          {
            id: 'a2',
            tool: 'save_post',
            summary: 'Save Week 1',
            confirmLabel: 'Save post',
            confirmIcon: null,
            editable: [],
            status: 'PENDING',
            createdAt: '2026-11-30T10:00:04Z',
          },
        ],
      })
      const { result } = setup()

      await act(() => result.current.openConversation('c9'))

      const [love, save] = result.current.pendingActions
      expect(love).toMatchObject({ confirmIcon: 'reaction:LOVE' })
      // No icon is no key at all, so a card without one is the same as before icons existed.
      expect(save).not.toHaveProperty('confirmIcon')
    })
  })

  it('waits for the student before an action runs, then confirms it', async () => {
    mocks.events = [
      { type: 'action', id: 'a1', summary: 'Save Week 1 to your saved posts' },
      { type: 'done', messageId: 'm1' },
    ]
    mocks.confirm.mockResolvedValue({ data: { id: 'a1', status: 'CONFIRMED' } })
    const { result } = setup()

    await act(() => result.current.send('Save it', null))
    expect(result.current.pendingActions).toEqual([
      expect.objectContaining({ id: 'a1', summary: 'Save Week 1 to your saved posts' }),
    ])
    expect(mocks.confirm).not.toHaveBeenCalled()

    await act(() => result.current.confirm('a1'))

    expect(mocks.confirm).toHaveBeenCalledWith('a1', {})
    expect(result.current.pendingActions).toEqual([])
    expect(result.current.actionNotes).toEqual([
      expect.objectContaining({ id: 'a1', text: 'Done.' }),
    ])
  })

  it('ties an action and what happened to it to the reply that proposed it', async () => {
    mocks.events = [
      { type: 'text', delta: 'Waiting for your OK.' },
      { type: 'action', id: 'a1', summary: 'Save Week 1' },
      { type: 'done', messageId: 'm1' },
    ]
    mocks.cancel.mockResolvedValue({ data: { id: 'a1', status: 'CANCELLED' } })
    const { result } = setup()

    await act(() => result.current.send('Save it', null))
    const reply = result.current.messages[1]
    expect(result.current.pendingActions).toEqual([
      { id: 'a1', summary: 'Save Week 1', confirmLabel: 'Do it', editable: [], turnKey: reply.key },
    ])

    await act(() => result.current.cancel('a1'))
    expect(result.current.actionNotes).toEqual([
      { id: 'a1', text: 'Cancelled.', turnKey: reply.key },
    ])
  })

  it('puts saved actions back under their replies, with what happened to them', async () => {
    mocks.getMessages.mockResolvedValue({
      data: [
        {
          id: 'm1',
          role: 'USER',
          content: 'Save it',
          createdAt: '2026-11-30T10:00:00Z',
          pointedAt: [],
        },
        {
          id: 'm2',
          role: 'MODEL',
          content: 'Waiting.',
          createdAt: '2026-11-30T10:00:05Z',
          pointedAt: [],
        },
        {
          id: 'm3',
          role: 'USER',
          content: 'And this',
          createdAt: '2026-11-30T10:01:00Z',
          pointedAt: [],
        },
        {
          id: 'm4',
          role: 'MODEL',
          content: 'Waiting.',
          createdAt: '2026-11-30T10:01:05Z',
          pointedAt: [],
        },
      ],
    })
    mocks.listActions.mockResolvedValue({
      data: [
        {
          id: 'a1',
          summary: 'Save Week 1',
          status: 'CANCELLED',
          createdAt: '2026-11-30T10:00:03Z',
        },
        { id: 'a2', summary: 'Save Week 2', status: 'PENDING', createdAt: '2026-11-30T10:01:03Z' },
      ],
    })
    const { result } = setup()

    await act(() => result.current.openConversation('c9'))

    expect(result.current.actionNotes).toEqual([{ id: 'a1', text: 'Cancelled.', turnKey: 'm2' }])
    expect(result.current.pendingActions).toEqual([
      { id: 'a2', summary: 'Save Week 2', confirmLabel: 'Do it', editable: [], turnKey: 'm4' },
    ])
  })

  describe('an action whose outcome is unknown', () => {
    const confirmUnknown = async () => {
      mocks.events = [{ type: 'action', id: 'a1', summary: 'Save Week 1' }]
      mocks.confirm.mockResolvedValue({ data: { id: 'a1', status: 'RUNNING' } })
      const hook = setup()
      await act(() => hook.result.current.send('Save it', null))
      await act(() => hook.result.current.confirm('a1'))
      return hook
    }

    it('is marked unknown, so the drawer can offer a check', async () => {
      const { result } = await confirmUnknown()

      expect(result.current.actionNotes).toEqual([
        expect.objectContaining({
          id: 'a1',
          unknown: true,
          text: expect.stringMatching(/not sure/i),
        }),
      ])
    })

    it('is checked again without sending another answer, and shows what happened', async () => {
      const { result } = await confirmUnknown()
      mocks.listActions.mockResolvedValue({
        data: [{ id: 'a1', summary: 'Save Week 1', status: 'CONFIRMED' }],
      })

      await act(() => result.current.recheck('a1'))

      expect(mocks.listActions).toHaveBeenLastCalledWith('c1')
      expect(mocks.confirm).toHaveBeenCalledTimes(1)
      expect(result.current.actionNotes).toEqual([
        expect.objectContaining({ id: 'a1', text: 'Done.' }),
      ])
      expect(result.current.actionNotes[0].unknown).toBeFalsy()
    })

    it('keeps the check when it is still unknown or the server can’t be reached', async () => {
      const { result } = await confirmUnknown()
      mocks.listActions.mockResolvedValue({
        data: [{ id: 'a1', summary: 'Save Week 1', status: 'RUNNING' }],
      })
      await act(() => result.current.recheck('a1'))
      expect(result.current.actionNotes).toEqual([
        expect.objectContaining({
          id: 'a1',
          unknown: true,
          text: expect.stringMatching(/still not sure/i),
        }),
      ])

      mocks.listActions.mockRejectedValue(new TypeError('Failed to fetch'))
      await act(() => result.current.recheck('a1'))
      expect(result.current.actionNotes).toEqual([
        expect.objectContaining({
          id: 'a1',
          unknown: true,
          text: expect.stringMatching(/couldn.t reach/i),
        }),
      ])
    })

    it('is marked unknown when a saved chat is opened', async () => {
      mocks.getMessages.mockResolvedValue({ data: [] })
      mocks.listActions.mockResolvedValue({
        data: [
          {
            id: 'a1',
            summary: 'Save Week 1',
            status: 'RUNNING',
            createdAt: '2026-11-30T10:00:03Z',
          },
        ],
      })
      const { result } = setup()

      await act(() => result.current.openConversation('c9'))

      expect(result.current.actionNotes).toEqual([
        expect.objectContaining({ id: 'a1', unknown: true }),
      ])
    })
  })

  it('stops ringing the old chat’s control when another chat is opened', async () => {
    mocks.getMessages.mockResolvedValue({ data: [] })
    const { result } = setup()
    act(() => result.current.pointAt('calendar'))

    await act(() => result.current.openConversation('c2'))

    expect(result.current.pointTarget).toBeNull()
  })

  it('is loading while a saved chat’s history is on its way, and not after', async () => {
    let finish!: (value: unknown) => void
    mocks.getMessages.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { result } = setup()

    let opening!: Promise<void>
    act(() => {
      opening = result.current.openConversation('c9')
    })
    expect(result.current.isLoading).toBe(true)

    await act(async () => {
      finish({ data: [] })
      await opening
    })
    expect(result.current.isLoading).toBe(false)
  })

  it('stops loading when the student starts a new chat before the old one loads', async () => {
    mocks.getMessages.mockReturnValue(new Promise(() => {}))
    const { result } = setup()
    act(() => {
      void result.current.openConversation('c9')
    })

    act(() => result.current.newChat())

    expect(result.current.isLoading).toBe(false)
  })

  it('cancels an action without running it', async () => {
    mocks.events = [{ type: 'action', id: 'a1', summary: 'Delete my post' }]
    mocks.cancel.mockResolvedValue({ data: { id: 'a1', status: 'CANCELLED' } })
    const { result } = setup()

    await act(() => result.current.send('Delete it', null))
    await act(() => result.current.cancel('a1'))

    expect(mocks.cancel).toHaveBeenCalledWith('a1')
    expect(mocks.confirm).not.toHaveBeenCalled()
    expect(result.current.pendingActions).toEqual([])
    expect(result.current.actionNotes).toEqual([
      expect.objectContaining({ id: 'a1', text: 'Cancelled.' }),
    ])
  })

  it('says when an action failed', async () => {
    mocks.events = [{ type: 'action', id: 'a1', summary: 'Save Week 1' }]
    mocks.confirm.mockResolvedValue({
      data: { id: 'a1', status: 'FAILED', error: 'That post was deleted' },
    })
    const { result } = setup()

    await act(() => result.current.send('Save it', null))
    await act(() => result.current.confirm('a1'))

    expect(result.current.actionNotes).toEqual([
      expect.objectContaining({ id: 'a1', text: 'That post was deleted' }),
    ])
  })

  it('marks the Assistant unavailable on a 503 and keeps the question', async () => {
    mocks.streamError = new ApiError('The Assistant is turned off', 503)
    const { result } = setup()

    await act(() => result.current.send('Hi', null))

    expect(result.current.unavailable).toBe(true)
    expect(result.current.messages).toEqual([
      expect.objectContaining({ role: 'user', content: 'Hi' }),
    ])
  })

  it('shows the server message when the daily limit is used up', async () => {
    mocks.streamError = new ApiError('You have used all 50 messages for today', 429)
    const { result } = setup()

    await act(() => result.current.send('Hi', null))

    expect(result.current.error).toBe('You have used all 50 messages for today')
    expect(result.current.unavailable).toBe(false)
  })

  it('opens a saved conversation with its messages and waiting actions', async () => {
    mocks.getMessages.mockResolvedValue({
      data: [
        { id: 'm1', role: 'USER', content: 'Hi', createdAt: '' },
        { id: 'm2', role: 'MODEL', content: 'Hello!', createdAt: '' },
      ],
    })
    mocks.listActions.mockResolvedValue({
      data: [
        { id: 'a1', summary: 'Save Week 1', status: 'PENDING' },
        { id: 'a0', summary: 'Old one', status: 'CONFIRMED' },
      ],
    })
    const { result } = setup()

    await act(() => result.current.openConversation('c9'))

    expect(mocks.getMessages).toHaveBeenCalledWith('c9')
    expect(result.current.conversationId).toBe('c9')
    expect(result.current.messages).toEqual([
      expect.objectContaining({ role: 'user', content: 'Hi' }),
      expect.objectContaining({ role: 'assistant', content: 'Hello!' }),
    ])
    expect(result.current.pendingActions).toEqual([
      expect.objectContaining({ id: 'a1', summary: 'Save Week 1' }),
    ])
  })

  it('asks the server for nothing until the drawer is first opened', () => {
    localStorage.setItem('assistant:conversation', 'c9')

    setup(false)

    expect(mocks.statusHook).toHaveBeenCalledWith({
      query: expect.objectContaining({ enabled: false }),
    })
    expect(mocks.listHook).toHaveBeenCalledWith({
      query: expect.objectContaining({ enabled: false }),
    })
    expect(mocks.getMessages).not.toHaveBeenCalled()
  })

  it('still works when the browser blocks site storage', () => {
    const blocked = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError')
    }
    const real = { ...localStorage }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked })
    try {
      const { result } = setup()
      expect(result.current.conversationId).toBeNull()
      act(() => result.current.newChat())
    } finally {
      vi.stubGlobal('localStorage', real)
    }
  })

  it('says so when a chat could not be deleted', async () => {
    mocks.remove.mockRejectedValue(new ApiError('Something went wrong', 500))
    const { result } = setup()

    await act(() => result.current.removeConversation('c9'))

    expect(result.current.error).toBe('Couldn’t delete that chat. Try again.')
  })

  it('says so when a rename is refused', async () => {
    mocks.rename.mockRejectedValue(
      new ApiError('title must be shorter than or equal to 80 characters', 400),
    )
    const { result } = setup()

    await act(() => result.current.renameConversation('c9', 'x'.repeat(100)))

    expect(result.current.error).toBe('Couldn’t rename that chat. Try a shorter name.')
  })

  it('comes back to the last conversation after a reload', async () => {
    localStorage.setItem('assistant:conversation', 'c9')
    mocks.getMessages.mockResolvedValue({ data: [] })

    setup()

    await waitFor(() => expect(mocks.getMessages).toHaveBeenCalledWith('c9'))
  })

  it('remembers where Noto pointed until the next question', async () => {
    mocks.events = [
      { type: 'point', target: 'share_note' },
      { type: 'text', delta: 'Use Share a note.' },
      { type: 'done', messageId: 'm1' },
    ]
    const { result } = setup()

    await act(() => result.current.send('Where do I upload notes?', null))
    expect(result.current.pointTarget).toBe('share_note')

    mocks.events = [{ type: 'done', messageId: 'm2' }]
    await act(() => result.current.send('Thanks', null))
    expect(result.current.pointTarget).toBeNull()
  })

  it('keeps what a reply pointed at on that reply, so it can point again later', async () => {
    mocks.events = [
      { type: 'point', target: 'share_note' },
      { type: 'text', delta: 'It is the Share a note button.' },
      { type: 'done', messageId: 'm1' },
    ]
    const { result } = setup()
    await act(() => result.current.send('Where do I upload notes?', null))
    mocks.events = [{ type: 'done', messageId: 'm2' }]
    await act(() => result.current.send('Thanks', null))
    expect(result.current.pointTarget).toBeNull()

    expect(result.current.messages[1]).toMatchObject({ role: 'assistant', points: ['share_note'] })
    act(() => result.current.pointAt('share_note'))
    expect(result.current.pointTarget).toBe('share_note')
  })

  it('reads what saved replies pointed at when a chat is opened', async () => {
    mocks.getMessages.mockResolvedValue({
      data: [
        { id: 'm1', role: 'USER', content: 'Where is the calendar?', createdAt: '', pointedAt: [] },
        {
          id: 'm2',
          role: 'MODEL',
          content: 'It is the Calendar link.',
          createdAt: '',
          pointedAt: ['calendar'],
        },
      ],
    })
    const { result } = setup()

    await act(() => result.current.openConversation('c9'))

    expect(result.current.messages[1]).toMatchObject({ points: ['calendar'] })
  })

  it('stops pointing when asked to', async () => {
    mocks.events = [{ type: 'point', target: 'calendar' }]
    const { result } = setup()
    await act(() => result.current.send('Where is the calendar?', null))

    act(() => result.current.clearPoint())

    expect(result.current.pointTarget).toBeNull()
  })

  it('renames a conversation with the trimmed title', async () => {
    mocks.rename.mockResolvedValue({ data: { id: 'c9', title: 'Recursion basics' } })
    const { result } = setup()

    await act(() => result.current.renameConversation('c9', '  Recursion basics  '))

    expect(mocks.rename).toHaveBeenCalledWith('c9', { title: 'Recursion basics' })
  })

  it('does not send an empty title', async () => {
    const { result } = setup()

    await act(() => result.current.renameConversation('c9', '   '))

    expect(mocks.rename).not.toHaveBeenCalled()
  })

  it('starts fresh on a new chat', async () => {
    mocks.events = [{ type: 'done', messageId: 'm1' }]
    const { result } = setup()
    await act(() => result.current.send('Hi', null))

    act(() => result.current.newChat())

    expect(result.current.conversationId).toBeNull()
    expect(result.current.messages).toEqual([])
    expect(localStorage.getItem('assistant:conversation')).toBeNull()
  })

  it('reads the daily count and the saved conversations', () => {
    const { result } = setup()

    expect(result.current.enabled).toBe(true)
    expect(result.current.remainingToday).toBe(42)
    expect(result.current.conversations).toEqual([
      { id: 'c9', title: 'Older chat', updatedAt: '2026-11-29T10:00:00Z' },
    ])
  })

  describe('when the student moves on before a request finishes', () => {
    function deferred<T>() {
      let resolve!: (value: T) => void
      let reject!: (err: unknown) => void
      const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
      })
      return { promise, resolve, reject }
    }
    const history = (content: string) => ({
      data: [{ id: `m-${content}`, role: 'USER', content, createdAt: '' }],
    })

    it('shows the chat opened last, even when an earlier one loads after it', async () => {
      const slowA = deferred<unknown>()
      mocks.getMessages.mockImplementation((id: string) =>
        id === 'cA' ? slowA.promise : Promise.resolve(history('from B')),
      )
      const { result } = setup()

      let openA!: Promise<void>
      act(() => {
        openA = result.current.openConversation('cA')
      })
      await act(() => result.current.openConversation('cB'))
      await act(async () => {
        slowA.resolve(history('from A'))
        await openA
      })

      expect(result.current.conversationId).toBe('cB')
      expect(result.current.messages).toEqual([expect.objectContaining({ content: 'from B' })])
    })

    it('keeps a new chat empty when the old one finishes loading afterwards', async () => {
      const slow = deferred<unknown>()
      mocks.getMessages.mockReturnValue(slow.promise)
      mocks.listActions.mockResolvedValue({ data: [{ id: 'a1', summary: 'x', status: 'PENDING' }] })
      const { result } = setup()

      let openA!: Promise<void>
      act(() => {
        openA = result.current.openConversation('cA')
      })
      act(() => result.current.newChat())
      await act(async () => {
        slow.resolve(history('old'))
        await openA
      })

      expect(result.current.conversationId).toBeNull()
      expect(result.current.messages).toEqual([])
      expect(result.current.pendingActions).toEqual([])
    })

    it('keeps the chat picked when a chat created by an earlier message arrives late', async () => {
      const slowCreate = deferred<{ data: { id: string } }>()
      mocks.create.mockReturnValue(slowCreate.promise)
      mocks.getMessages.mockResolvedValue(history('from B'))
      const { result } = setup()

      let sending!: Promise<void>
      act(() => {
        sending = result.current.send('Hi', null)
      })
      await act(() => result.current.openConversation('cB'))
      await act(async () => {
        slowCreate.resolve({ data: { id: 'cNew' } })
        await sending
      })

      expect(result.current.conversationId).toBe('cB')
      expect(localStorage.getItem('assistant:conversation')).toBe('cB')
      expect(mocks.stream).not.toHaveBeenCalled()
    })

    it('keeps the chat open when loading it fails for a moment, and says so', async () => {
      mocks.getMessages.mockRejectedValue(new ApiError('Bad gateway', 502))
      const { result } = setup()

      await act(() => result.current.openConversation('c9'))

      expect(result.current.conversationId).toBe('c9')
      expect(localStorage.getItem('assistant:conversation')).toBe('c9')
      expect(result.current.error).toMatch(/couldn.t load/i)
    })

    it('offers to try loading the chat again, and clears the error once it loads', async () => {
      mocks.getMessages.mockRejectedValueOnce(new ApiError('Bad gateway', 502))
      const { result } = setup()
      await act(() => result.current.openConversation('c9'))
      expect(result.current.retry).toBeTypeOf('function')

      mocks.getMessages.mockResolvedValue({ data: [] })
      await act(() => result.current.retry!())

      expect(mocks.getMessages).toHaveBeenLastCalledWith('c9')
      expect(result.current.error).toBeNull()
      expect(result.current.retry).toBeNull()
    })

    it('starts fresh when the chat no longer exists', async () => {
      mocks.getMessages.mockRejectedValue(new ApiError('Conversation not found', 404))
      const { result } = setup()

      await act(() => result.current.openConversation('c9'))

      expect(result.current.conversationId).toBeNull()
      expect(localStorage.getItem('assistant:conversation')).toBeNull()
    })

    it('does not put an action’s result into a chat opened meanwhile', async () => {
      mocks.events = [{ type: 'action', id: 'a1', summary: 'Save Week 1' }]
      const slowConfirm = deferred<unknown>()
      mocks.confirm.mockReturnValue(slowConfirm.promise)
      mocks.getMessages.mockResolvedValue({ data: [] })
      const { result } = setup()
      await act(() => result.current.send('Save it', null))

      let confirming!: Promise<void>
      act(() => {
        confirming = result.current.confirm('a1')
      })
      await act(() => result.current.openConversation('cB'))
      await act(async () => {
        slowConfirm.resolve({ data: { id: 'a1', status: 'CONFIRMED' } })
        await confirming
      })

      expect(result.current.actionNotes).toEqual([])
    })

    it('keeps a card’s result when the student sends another message in the same chat meanwhile', async () => {
      mocks.events = [{ type: 'action', id: 'a1', summary: 'Save Week 1' }]
      const slowConfirm = deferred<unknown>()
      mocks.confirm.mockReturnValue(slowConfirm.promise)
      const { result } = setup()
      await act(() => result.current.send('Save it', null))

      let confirming!: Promise<void>
      act(() => {
        confirming = result.current.confirm('a1')
      })
      mocks.events = [{ type: 'done', messageId: 'm2' }]
      await act(() => result.current.send('Thanks', null))
      await act(async () => {
        slowConfirm.resolve({ data: { id: 'a1', status: 'CONFIRMED' } })
        await confirming
      })

      expect(result.current.actionNotes).toEqual([
        expect.objectContaining({ id: 'a1', text: 'Done.' }),
      ])
    })

    it('puts the card back when neither the answer nor the check reached the server', async () => {
      mocks.events = [{ type: 'action', id: 'a1', summary: 'Save Week 1' }]
      mocks.confirm.mockRejectedValue(new TypeError('Failed to fetch'))
      const { result } = setup()
      await act(() => result.current.send('Save it', null))
      mocks.listActions.mockRejectedValue(new TypeError('Failed to fetch'))

      await act(() => result.current.confirm('a1'))

      expect(result.current.pendingActions).toEqual([expect.objectContaining({ id: 'a1' })])
      expect(result.current.actionNotes).toEqual([
        expect.objectContaining({ id: 'a1', text: expect.stringMatching(/couldn.t reach/i) }),
      ])
    })

    it('shows one result line per card, the latest, when a card is answered twice', async () => {
      mocks.events = [{ type: 'action', id: 'a1', summary: 'Save Week 1' }]
      mocks.confirm.mockRejectedValueOnce(new TypeError('Failed to fetch'))
      const { result } = setup()
      await act(() => result.current.send('Save it', null))
      mocks.listActions.mockResolvedValue({
        data: [{ id: 'a1', summary: 'Save Week 1', status: 'PENDING' }],
      })
      await act(() => result.current.confirm('a1'))
      mocks.confirm.mockResolvedValue({ data: { id: 'a1', status: 'CONFIRMED' } })

      await act(() => result.current.confirm('a1'))

      expect(result.current.actionNotes).toEqual([
        expect.objectContaining({ id: 'a1', text: 'Done.' }),
      ])
    })

    it('clears the old chat at once when another is opened, before it loads', async () => {
      mocks.events = [{ type: 'text', delta: 'Old answer' }]
      const slow = deferred<unknown>()
      mocks.getMessages.mockReturnValue(slow.promise)
      const { result } = setup()
      await act(() => result.current.send('Old question', null))

      act(() => {
        void result.current.openConversation('cB')
      })

      expect(result.current.messages).toEqual([])
      expect(result.current.pendingActions).toEqual([])
    })

    it('leaves the chat the student moved to alone when deleting another one finishes', async () => {
      const slowDelete = deferred<unknown>()
      mocks.remove.mockReturnValue(slowDelete.promise)
      mocks.getMessages.mockResolvedValue(history('from B'))
      const { result } = setup()
      await act(() => result.current.openConversation('cA'))

      let deleting!: Promise<void>
      act(() => {
        deleting = result.current.removeConversation('cA')
      })
      await act(() => result.current.openConversation('cB'))
      await act(async () => {
        slowDelete.resolve({})
        await deleting
      })

      expect(result.current.conversationId).toBe('cB')
      expect(result.current.messages).toEqual([expect.objectContaining({ content: 'from B' })])
    })

    it('puts the card back when the answer never reached the server and it is still waiting', async () => {
      mocks.events = [{ type: 'action', id: 'a1', summary: 'Save Week 1' }]
      mocks.confirm.mockRejectedValue(new TypeError('Failed to fetch'))
      const { result } = setup()
      await act(() => result.current.send('Save it', null))
      mocks.listActions.mockResolvedValue({
        data: [{ id: 'a1', summary: 'Save Week 1', status: 'PENDING' }],
      })

      await act(() => result.current.confirm('a1'))

      expect(mocks.listActions).toHaveBeenLastCalledWith('c1')
      expect(mocks.confirm).toHaveBeenCalledTimes(1)
      expect(result.current.pendingActions).toEqual([
        expect.objectContaining({ id: 'a1', summary: 'Save Week 1' }),
      ])
    })

    it('keeps the stored reason when the check finds the action failed', async () => {
      mocks.events = [{ type: 'action', id: 'a1', summary: 'Save Week 1' }]
      mocks.confirm.mockRejectedValue(new TypeError('Failed to fetch'))
      const { result } = setup()
      await act(() => result.current.send('Save it', null))
      mocks.listActions.mockResolvedValue({
        data: [
          {
            id: 'a1',
            summary: 'Save Week 1',
            status: 'FAILED',
            result: { error: 'That post was deleted' },
          },
        ],
      })

      await act(() => result.current.confirm('a1'))

      expect(result.current.actionNotes).toEqual([
        expect.objectContaining({ id: 'a1', text: 'That post was deleted' }),
      ])
    })

    it('shows the outcome in its chat when the student left and came back before it answered', async () => {
      mocks.events = [{ type: 'action', id: 'a1', summary: 'Save Week 1' }]
      const answer = deferred<unknown>()
      mocks.confirm.mockReturnValue(answer.promise)
      const { result } = setup()
      await act(() => result.current.send('Save it', null))
      let confirming!: Promise<void>
      act(() => {
        confirming = result.current.confirm('a1')
      })

      // To another chat and back. The list for c1 is read before the answer and still says
      // PENDING; it must not bring the card back.
      mocks.getMessages.mockResolvedValue({ data: [] })
      await act(() => result.current.openConversation('cB'))
      mocks.listActions.mockResolvedValue({
        data: [{ id: 'a1', summary: 'Save Week 1', status: 'PENDING', createdAt: '' }],
      })
      await act(() => result.current.openConversation('c1'))
      expect(result.current.pendingActions).toEqual([])

      await act(async () => {
        answer.resolve({ data: { id: 'a1', status: 'CONFIRMED' } })
        await confirming
      })

      expect(result.current.pendingActions).toEqual([])
      expect(result.current.actionNotes).toEqual([
        expect.objectContaining({ id: 'a1', text: 'Done.' }),
      ])
    })

    it('keeps the outcome out of another chat that is open when it answers', async () => {
      mocks.events = [{ type: 'action', id: 'a1', summary: 'Save Week 1' }]
      const answer = deferred<unknown>()
      mocks.confirm.mockReturnValue(answer.promise)
      const { result } = setup()
      await act(() => result.current.send('Save it', null))
      let confirming!: Promise<void>
      act(() => {
        confirming = result.current.confirm('a1')
      })
      mocks.getMessages.mockResolvedValue({ data: [] })
      await act(() => result.current.openConversation('cB'))

      await act(async () => {
        answer.resolve({ data: { id: 'a1', status: 'CONFIRMED' } })
        await confirming
      })

      expect(result.current.actionNotes).toEqual([])
    })

    it('leaves the card gone when the action went through though the answer was lost', async () => {
      mocks.events = [{ type: 'action', id: 'a1', summary: 'Save Week 1' }]
      mocks.confirm.mockRejectedValue(new TypeError('Failed to fetch'))
      const { result } = setup()
      await act(() => result.current.send('Save it', null))
      mocks.listActions.mockResolvedValue({
        data: [{ id: 'a1', summary: 'Save Week 1', status: 'CONFIRMED' }],
      })

      await act(() => result.current.confirm('a1'))

      expect(result.current.pendingActions).toEqual([])
      expect(result.current.actionNotes).toEqual([
        expect.objectContaining({ id: 'a1', text: 'Done.' }),
      ])
    })
  })
})
