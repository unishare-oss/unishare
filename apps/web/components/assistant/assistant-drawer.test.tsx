import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AssistantDrawer } from './assistant-drawer'

const mocks = vi.hoisted(() => ({
  pathname: '/feed',
  assistant: {} as Record<string, unknown>,
  active: false,
}))

vi.mock('next/navigation', () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('@/components/noto/noto', () => ({ Noto: () => <span data-testid="noto" /> }))
vi.mock('@/hooks/use-assistant', () => ({
  useAssistant: (options: { active: boolean }) => {
    mocks.active = options.active
    return mocks.assistant
  },
}))

function assistant(overrides: Record<string, unknown> = {}) {
  return {
    enabled: true,
    remainingToday: 42,
    conversations: [],
    conversationId: null,
    messages: [],
    pendingActions: [],
    surfaces: [],
    building: null,
    pointTarget: null,
    clearPoint: vi.fn(),
    pointAt: vi.fn(),
    actionNotes: [],
    isPending: false,
    unavailable: false,
    error: null,
    retry: null,
    send: vi.fn(),
    openConversation: vi.fn(),
    newChat: vi.fn(),
    confirm: vi.fn(),
    cancel: vi.fn(),
    recheck: vi.fn(),
    removeConversation: vi.fn(),
    renameConversation: vi.fn(),
    ...overrides,
  }
}

const open = () => fireEvent.click(screen.getByRole('button', { name: /ask noto/i }))
const drawer = () => screen.getByRole('complementary', { name: 'Noto' })

function type(text: string) {
  const box = within(drawer()).getByRole('textbox')
  fireEvent.change(box, { target: { value: text } })
  fireEvent.keyDown(box, { key: 'Enter' })
}

describe('AssistantDrawer', () => {
  beforeEach(() => {
    mocks.pathname = '/feed'
    mocks.assistant = assistant()
  })

  it('gives every control in the drawer a 44px touch target on phones', () => {
    mocks.assistant = assistant({
      conversations: [{ id: 'c9', title: 'Recursion help', updatedAt: '2026-11-29T10:00:00Z' }],
      pendingActions: [{ id: 'a1', summary: 'Save Week 1' }],
    })
    render(<AssistantDrawer />)
    open()

    for (const name of ['Past chats', 'New chat', /close/i, 'Do it', 'Not now']) {
      expect(screen.getByRole('button', { name }).className).toMatch(/max-md:(size|h)-11/)
    }
    fireEvent.click(screen.getByRole('button', { name: 'Past chats' }))
    for (const name of ['Rename Recursion help', 'Delete Recursion help']) {
      expect(screen.getByRole('button', { name }).className).toContain('max-md:size-11')
    }
  })

  it('stretches the small links under a reply to a 44px touch target on phones', () => {
    mocks.assistant = assistant({
      messages: [
        {
          key: 'a1',
          role: 'assistant',
          content: 'It is the Calendar link.',
          steps: [],
          sources: [{ id: 'p1', title: 'Week 1' }],
          points: ['calendar'],
        },
      ],
    })
    render(<AssistantDrawer />)
    open()

    // Source chips reach 44px themselves on phones.
    expect(screen.getByRole('link', { name: 'Week 1' }).className).toContain('max-md:min-h-11')
  })

  it('shows opening a control Noto pointed at as a button, not a text link', () => {
    mocks.assistant = assistant({
      messages: [
        {
          key: 'a1',
          role: 'assistant',
          content: 'Use Calendar.',
          steps: [],
          sources: [],
          points: ['calendar'],
        },
      ],
    })
    render(<AssistantDrawer />)
    open()

    const open_ = screen.getByRole('link', { name: 'Open Calendar' })
    expect(open_.getAttribute('data-variant')).toBe('neutral')
    expect(open_.className).toContain('max-md:h-11')
  })

  it('centres the line under the message box', () => {
    render(<AssistantDrawer />)
    open()

    expect(screen.getByText(/Noto can make mistakes/).className).toContain('text-center')
  })

  it('starts the past chats list right under the header, without the chat’s top padding', () => {
    mocks.assistant = assistant({
      conversations: [{ id: 'c9', title: 'Recursion help', updatedAt: '2026-11-29T10:00:00Z' }],
    })
    render(<AssistantDrawer />)
    open()
    const scroller = drawer().querySelector('.overscroll-contain')!
    expect(scroller.className).toContain('py-6')

    fireEvent.click(screen.getByRole('button', { name: 'Past chats' }))

    expect(scroller.className).not.toContain('py-6')
    expect(scroller.className).toContain('py-2')
  })

  it('keeps scrolling inside the chat instead of moving the page behind it', () => {
    render(<AssistantDrawer />)
    open()

    expect(drawer().querySelector('.overscroll-contain')).not.toBeNull()
  })

  it('opens from the Noto button and closes on Escape', () => {
    render(<AssistantDrawer />)
    expect(screen.queryByRole('complementary', { name: 'Noto' })).toBeNull()

    open()
    expect(drawer()).toBeTruthy()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('complementary', { name: 'Noto' })).toBeNull()
  })

  it('gives focus back to the Noto button when the drawer closes', () => {
    render(<AssistantDrawer />)
    screen.getByRole('button', { name: /ask noto/i }).focus()
    open()

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: /ask noto/i }))
  })

  it('only starts talking to the server once the drawer is opened', () => {
    render(<AssistantDrawer />)
    expect(mocks.active).toBe(false)

    open()
    expect(mocks.active).toBe(true)

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(mocks.active).toBe(true)
  })

  it('toggles with Ctrl+J', () => {
    render(<AssistantDrawer />)

    fireEvent.keyDown(window, { key: 'j', ctrlKey: true })
    expect(drawer()).toBeTruthy()

    fireEvent.keyDown(window, { key: 'j', ctrlKey: true })
    expect(screen.queryByRole('complementary', { name: 'Noto' })).toBeNull()
  })

  it('sends a question with the page it was asked from', () => {
    mocks.pathname = '/posts/p1'
    render(<AssistantDrawer />)
    open()

    type('Explain this')

    expect(mocks.assistant.send).toHaveBeenCalledWith('Explain this', {
      route: '/posts/p1',
      postId: 'p1',
    })
  })

  it('leaves the page out once the student removes it', () => {
    mocks.pathname = '/posts/p1'
    render(<AssistantDrawer />)
    open()

    fireEvent.click(screen.getByRole('button', { name: /don.t use this page/i }))
    type('Explain recursion')

    expect(mocks.assistant.send).toHaveBeenCalledWith('Explain recursion', null)
  })

  it('uses the page again after the student moves away and comes back', () => {
    mocks.pathname = '/posts/p1'
    const { rerender } = render(<AssistantDrawer />)
    open()
    fireEvent.click(screen.getByRole('button', { name: /don.t use this page/i }))

    mocks.pathname = '/posts/p2'
    rerender(<AssistantDrawer />)
    mocks.pathname = '/posts/p1'
    rerender(<AssistantDrawer />)
    type('Explain this')

    expect(mocks.assistant.send).toHaveBeenCalledWith('Explain this', {
      route: '/posts/p1',
      postId: 'p1',
    })
  })

  it('shows the starter questions as the shared suggestion chips', () => {
    render(<AssistantDrawer />)
    open()

    const chips = screen.getByLabelText('Suggested questions')
    expect(within(chips).getAllByRole('button')).toHaveLength(3)
  })

  it('offers starter questions in a new chat and sends the one picked', () => {
    render(<AssistantDrawer />)
    open()

    fireEvent.click(screen.getByRole('button', { name: 'What exams do I have soon?' }))

    expect(mocks.assistant.send).toHaveBeenCalledWith('What exams do I have soon?', {
      route: '/feed',
    })
  })

  it('lists the notes Noto consulted under the answer, set apart from it, without its status lines', () => {
    mocks.assistant = assistant({
      messages: [
        { key: 'q1', role: 'user', content: 'Why?', steps: [], sources: [], points: [] },
        {
          key: 'a1',
          role: 'assistant',
          content: 'Convert it first.',
          steps: ['Reading this note…'],
          sources: [{ id: 'p1', title: 'Week 1' }],
          points: [],
        },
      ],
    })
    render(<AssistantDrawer />)
    open()

    expect(screen.getByText('Convert it first.')).toBeTruthy()
    // Status lines are progress: once the answer is written they go.
    expect(screen.queryByText('Reading this note…')).toBeNull()
    const sources = screen.getByRole('list', { name: 'Sources consulted' })
    expect(sources.closest('[data-sources]')?.className).toContain('border-t')
    expect(screen.getByText('Sources consulted')).toBeTruthy()
    expect(within(sources).getByRole('link', { name: 'Week 1' }).getAttribute('href')).toBe(
      '/posts/p1',
    )
  })

  it('shows one source and the rest behind a "+N more" button', () => {
    const sources = ['A', 'B', 'C', 'D', 'E'].map((t, i) => ({ id: `p${i}`, title: `Note ${t}` }))
    mocks.assistant = assistant({
      messages: [
        { key: 'a1', role: 'assistant', content: 'Here you go.', steps: [], sources, points: [] },
      ],
    })
    render(<AssistantDrawer />)
    open()

    const list = screen.getByRole('list', { name: 'Sources consulted' })
    expect(within(list).getAllByRole('link')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: '+4 more' }))
    expect(within(list).getAllByRole('link')).toHaveLength(5)
    expect(screen.queryByRole('button', { name: '+4 more' })).toBeNull()
  })

  it('keeps the chat to the drawer width, however wide a reply is', () => {
    mocks.assistant = assistant({
      messages: [
        { key: 'a1', role: 'assistant', content: 'Hi.', steps: [], sources: [], points: [] },
      ],
    })
    render(<AssistantDrawer />)
    open()

    // A plain grid column grows to its widest message; grid-cols-1 is minmax(0, 1fr), which can't.
    const list = screen.getByText('Hi.').closest('.text-sm')!.parentElement!
    expect(list.className).toContain('grid-cols-1')
  })

  it('offers a check beside an action whose outcome is unknown, and only checks', () => {
    const recheck = vi.fn()
    mocks.assistant = assistant({
      messages: [
        {
          key: 'a1-turn',
          role: 'assistant',
          content: 'Saving it.',
          steps: [],
          sources: [],
          points: [],
        },
      ],
      actionNotes: [
        { id: 'a1', text: 'Not sure this went through yet.', unknown: true, turnKey: 'a1-turn' },
        { id: 'a2', text: 'Done.', turnKey: 'a1-turn' },
      ],
      recheck,
    })
    render(<AssistantDrawer />)
    open()

    expect(screen.getAllByRole('button', { name: 'Check again' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(recheck).toHaveBeenCalledWith('a1')
    expect(mocks.assistant.confirm).not.toHaveBeenCalled()
  })

  it('draws no empty bubble for a saved reply that has nothing to show', () => {
    mocks.assistant = assistant({
      messages: [
        { key: 'q1', role: 'user', content: 'Save Week 1', steps: [], sources: [], points: [] },
        { key: 'a1', role: 'assistant', content: '', steps: [], sources: [], points: [] },
      ],
    })
    render(<AssistantDrawer />)
    open()

    const bubbles = drawer().querySelectorAll('.overscroll-contain .rounded-lg')
    expect([...bubbles].map((b) => b.textContent?.trim())).toEqual(['Save Week 1'])
  })

  it('shows a step Noto repeated once, with how many times', () => {
    mocks.assistant = assistant({
      messages: [
        {
          key: 'a1',
          role: 'assistant',
          content: '',
          steps: ['Searching posts…', 'Searching posts…', 'Searching posts…', 'Preparing to save…'],
          sources: [],
          points: [],
        },
      ],
      isPending: true,
    })
    render(<AssistantDrawer />)
    open()

    expect(screen.getAllByText(/Searching posts…/)).toHaveLength(1)
    expect(screen.getByText('Searching posts… ×3')).toBeTruthy()
    expect(screen.getByText('Preparing to save…')).toBeTruthy()
  })

  it('asks before an action runs and passes on the answer', () => {
    mocks.assistant = assistant({
      pendingActions: [{ id: 'a1', summary: 'Save Week 1 to your saved posts' }],
    })
    render(<AssistantDrawer />)
    expect(screen.getByRole('button', { name: /1 waiting for your ok/i })).toBeTruthy()
    open()

    expect(screen.getByText('Save Week 1 to your saved posts')).toBeTruthy()
    // A card saved before buttons had their own words still says Do it.
    fireEvent.click(screen.getByRole('button', { name: 'Do it' }))
    expect(mocks.assistant.confirm).toHaveBeenCalledWith('a1', undefined)

    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(mocks.assistant.cancel).toHaveBeenCalledWith('a1')
  })

  it('names the confirm button after what it does', () => {
    mocks.assistant = assistant({
      pendingActions: [
        { id: 'a1', summary: 'Save Week 1', confirmLabel: 'Save post', editable: [] },
      ],
    })
    render(<AssistantDrawer />)
    open()

    fireEvent.click(screen.getByRole('button', { name: 'Save post' }))
    expect(mocks.assistant.confirm).toHaveBeenCalledWith('a1', undefined)
    expect(screen.queryByRole('button', { name: 'Do it' })).toBeNull()
  })

  describe('while Noto is writing a quiz or cards', () => {
    const replying = (overrides: Record<string, unknown>) =>
      assistant({
        messages: [
          { key: 'q1', role: 'user', content: 'Quiz me', steps: [], sources: [], points: [] },
          {
            key: 'a1',
            role: 'assistant',
            content: 'Sure.',
            steps: ['Writing practice questions…'],
            sources: [],
            points: [],
          },
        ],
        ...overrides,
      })

    it('shows a placeholder for it, so the wait is not an empty gap', () => {
      mocks.assistant = replying({ isPending: true, building: 'practice_quiz' })
      render(<AssistantDrawer />)
      open()

      expect(screen.getByTestId('surface-placeholder').textContent).toContain(
        'Writing practice questions…',
      )
    })

    it('says flashcards for flashcards', () => {
      mocks.assistant = replying({ isPending: true, building: 'flashcards' })
      render(<AssistantDrawer />)
      open()

      expect(screen.getByTestId('surface-placeholder').textContent).toContain('Making flashcards…')
    })

    it.each([
      ['nothing is being written', { isPending: true, building: null }],
      ['the reply is not on its way any more', { isPending: false, building: 'flashcards' }],
    ])('shows no placeholder when %s', (_name, state) => {
      mocks.assistant = replying(state)
      render(<AssistantDrawer />)
      open()

      expect(screen.queryByTestId('surface-placeholder')).toBeNull()
    })
  })

  it('draws what Noto drew under the reply it belongs to', async () => {
    mocks.assistant = assistant({
      messages: [
        { key: 'a1', role: 'assistant', content: 'Which one?', steps: [], sources: [], points: [] },
      ],
      surfaces: [
        {
          id: 's1',
          kind: 'choice',
          turnKey: 'a1',
          answers: ['CSC102', 'CSC209'],
          messages: [
            {
              version: '1.0',
              createSurface: {
                surfaceId: 'choice',
                catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
              },
            },
            {
              version: '1.0',
              updateComponents: {
                surfaceId: 'choice',
                components: [
                  { id: 'root', component: 'Column', children: ['question', 'option_0'] },
                  { id: 'question', component: 'Text', text: 'Which course?' },
                  {
                    id: 'option_0',
                    component: 'Button',
                    child: 'option_0_label',
                    action: { event: { name: 'pick', context: { index: 1 } } },
                  },
                  { id: 'option_0_label', component: 'Text', text: 'CSC209' },
                ],
              },
            },
          ],
        },
      ],
    })
    render(<AssistantDrawer />)
    open()

    expect(await screen.findByText('Which course?')).toBeTruthy()
    // A pick is the student's next message, sent like a typed one.
    fireEvent.click(screen.getByRole('button', { name: 'CSC209' }))
    await waitFor(() =>
      expect(mocks.assistant.send).toHaveBeenCalledWith('CSC209', { route: '/feed' }),
    )
  })

  it('does not take a pick while a reply is on its way', async () => {
    mocks.assistant = assistant({
      isPending: true,
      messages: [
        { key: 'a1', role: 'assistant', content: 'Which one?', steps: [], sources: [], points: [] },
      ],
      surfaces: [
        {
          id: 's1',
          kind: 'choice',
          turnKey: 'a1',
          answers: ['CSC209'],
          messages: [
            {
              version: '1.0',
              createSurface: {
                surfaceId: 'choice',
                catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
              },
            },
            {
              version: '1.0',
              updateComponents: {
                surfaceId: 'choice',
                components: [
                  { id: 'root', component: 'Column', children: ['option_0'] },
                  {
                    id: 'option_0',
                    component: 'Button',
                    child: 'option_0_label',
                    action: { event: { name: 'pick', context: { index: 0 } } },
                  },
                  { id: 'option_0_label', component: 'Text', text: 'CSC209' },
                ],
              },
            },
          ],
        },
      ],
    })
    render(<AssistantDrawer />)
    open()

    fireEvent.click(await screen.findByRole('button', { name: 'CSC209' }))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(mocks.assistant.send).not.toHaveBeenCalled()
  })

  it('shows a card and an answered action under the reply that proposed them', () => {
    mocks.assistant = assistant({
      messages: [
        {
          key: 'a1',
          role: 'assistant',
          content: 'First reply',
          steps: [],
          sources: [],
          points: [],
        },
        {
          key: 'a2',
          role: 'assistant',
          content: 'Second reply',
          steps: [],
          sources: [],
          points: [],
        },
      ],
      pendingActions: [{ id: 'x2', summary: 'Save Week 2', turnKey: 'a1' }],
      actionNotes: [{ id: 'x1', text: 'Cancelled.', turnKey: 'a1' }],
    })
    render(<AssistantDrawer />)
    open()

    const order = (text: string) => screen.getByText(text)
    const before = (a: HTMLElement, b: HTMLElement) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(before(order('First reply'), order('Cancelled.'))).toBe(true)
    expect(before(order('Save Week 2'), order('Second reply'))).toBe(true)
    expect(before(order('Cancelled.'), order('Second reply'))).toBe(true)
  })

  it('says what happened to an answered action', () => {
    mocks.assistant = assistant({ actionNotes: [{ id: 'a1', text: 'Done.' }] })
    render(<AssistantDrawer />)
    open()

    expect(screen.getByText('Done.')).toBeTruthy()
  })

  it('says when the Assistant is busy or switched off', () => {
    mocks.assistant = assistant({ unavailable: true })
    render(<AssistantDrawer />)
    open()

    expect(screen.getByText(/busy or switched off/i)).toBeTruthy()
  })

  it('says the Assistant is turned off when the server has no key', () => {
    mocks.assistant = assistant({ enabled: false })
    render(<AssistantDrawer />)
    open()

    expect(screen.getByText(/turned off/i)).toBeTruthy()
    expect(within(drawer()).queryByRole('textbox')).toBeNull()
  })

  it('shows an error as a warning that stands out, with a way to try again', () => {
    const retry = vi.fn()
    mocks.assistant = assistant({ error: 'Couldn’t load this chat.', retry })
    render(<AssistantDrawer />)
    open()

    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('Couldn’t load this chat.')
    expect(alert.className).toMatch(/bg-brand-soft/)
    expect(alert.className).toMatch(/items-center/)
    expect(alert.lastElementChild?.textContent).toBe('Try again')
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalled()
  })

  it('does not greet the student as in a new chat when their chat failed to load', () => {
    mocks.assistant = assistant({
      conversationId: 'c9',
      error: 'Couldn’t load this chat.',
      retry: vi.fn(),
    })
    render(<AssistantDrawer />)
    open()

    expect(screen.queryByText(/what should we work on/i)).toBeNull()
    expect(screen.queryByRole('button', { name: 'What exams do I have soon?' })).toBeNull()
  })

  it('makes the quiet buttons look like buttons, not plain text', () => {
    mocks.assistant = assistant({ pendingActions: [{ id: 'a1', summary: 'Save Week 1' }] })
    render(<AssistantDrawer />)
    open()

    expect(screen.getByRole('button', { name: 'Not now' }).className).toContain('border-line')
    expect(screen.getByRole('button', { name: 'Past chats' }).className).not.toContain(
      'text-muted-foreground',
    )
  })

  it('shows the error from a refused message, such as the daily limit', () => {
    mocks.assistant = assistant({ error: 'You have used all 50 messages for today' })
    render(<AssistantDrawer />)
    open()

    expect(screen.getByText('You have used all 50 messages for today')).toBeTruthy()
  })

  it('says when Noto is back instead of offering a box that will be refused, at 0 left', () => {
    mocks.assistant = assistant({ remainingToday: 0 })
    render(<AssistantDrawer />)
    open()

    expect(within(drawer()).queryByRole('textbox')).toBeNull()
    expect(screen.getByText(/used today.s messages\. noto is back tomorrow/i)).toBeTruthy()
  })

  it('turns the starter questions off at 0 messages left', () => {
    mocks.assistant = assistant({ remainingToday: 0 })
    render(<AssistantDrawer />)
    open()

    expect(
      (screen.getByRole('button', { name: 'What exams do I have soon?' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
  })

  it('still shows a chat that failed to load, with Try again, at 0 messages left', () => {
    const retry = vi.fn()
    mocks.assistant = assistant({
      remainingToday: 0,
      conversationId: 'c9',
      error: 'Couldn’t load this chat.',
      retry,
    })
    render(<AssistantDrawer />)
    open()

    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('Couldn’t load this chat.')
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalled()
  })

  it('lets nothing be sent while a saved chat is still loading', () => {
    mocks.assistant = assistant({ isLoading: true })
    render(<AssistantDrawer />)
    open()

    expect((within(drawer()).getByRole('textbox') as HTMLTextAreaElement).disabled).toBe(true)
    expect(
      (screen.getByRole('button', { name: 'What exams do I have soon?' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
  })

  it('shows how many messages are left today and that Google may use prompts', () => {
    render(<AssistantDrawer />)
    open()

    expect(screen.getByText(/42 messages left today/)).toBeTruthy()
    expect(screen.getByText(/Google may use what you type/)).toBeTruthy()
    expect(screen.getByText(/your name and university/)).toBeTruthy()
  })

  it('lists past chats and opens the one picked', () => {
    mocks.assistant = assistant({
      conversations: [{ id: 'c9', title: 'Recursion help', updatedAt: '2026-11-29T10:00:00Z' }],
    })
    render(<AssistantDrawer />)
    open()

    fireEvent.click(screen.getByRole('button', { name: 'Past chats' }))
    fireEvent.click(screen.getByRole('button', { name: 'Recursion help' }))

    expect(mocks.assistant.openConversation).toHaveBeenCalledWith('c9')
  })

  it('renames a past chat', () => {
    mocks.assistant = assistant({
      conversations: [{ id: 'c9', title: 'Recursion help', updatedAt: '2026-11-29T10:00:00Z' }],
    })
    render(<AssistantDrawer />)
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Past chats' }))

    fireEvent.click(screen.getByRole('button', { name: 'Rename Recursion help' }))
    const box = screen.getByRole('textbox', { name: 'Chat name' })
    expect(box.getAttribute('maxlength')).toBe('80')
    fireEvent.change(box, { target: { value: 'Recursion basics' } })
    fireEvent.keyDown(box, { key: 'Enter' })

    expect(mocks.assistant.renameConversation).toHaveBeenCalledWith('c9', 'Recursion basics')
  })

  it('does not rename on the Enter that finishes an IME character', () => {
    mocks.assistant = assistant({
      conversations: [{ id: 'c9', title: 'Recursion help', updatedAt: '2026-11-29T10:00:00Z' }],
    })
    render(<AssistantDrawer />)
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Past chats' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rename Recursion help' }))

    const box = screen.getByRole('textbox', { name: 'Chat name' })
    fireEvent.change(box, { target: { value: 'ทบทวน' } })
    fireEvent.keyDown(box, { key: 'Enter', isComposing: true })

    expect(mocks.assistant.renameConversation).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Chat name' })).toBeTruthy()
  })

  it('leaves the name alone when renaming is cancelled with Escape', () => {
    mocks.assistant = assistant({
      conversations: [{ id: 'c9', title: 'Recursion help', updatedAt: '2026-11-29T10:00:00Z' }],
    })
    render(<AssistantDrawer />)
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Past chats' }))

    fireEvent.click(screen.getByRole('button', { name: 'Rename Recursion help' }))
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Chat name' }), { key: 'Escape' })

    expect(mocks.assistant.renameConversation).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Recursion help' })).toBeTruthy()
    expect(drawer()).toBeTruthy()
  })

  it('marks the open chat and says when each chat was last used', () => {
    mocks.assistant = assistant({
      conversationId: 'c9',
      conversations: [
        { id: 'c9', title: 'Recursion help', updatedAt: new Date().toISOString() },
        { id: 'c8', title: 'Recursion help', updatedAt: '2026-11-01T10:00:00Z' },
      ],
    })
    render(<AssistantDrawer />)
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Past chats' }))

    const [current, older] = screen.getAllByRole('button', { name: 'Recursion help' })
    expect(current.getAttribute('aria-current')).toBe('true')
    expect(older.getAttribute('aria-current')).toBeNull()
    expect(current.textContent).toMatch(/ago|less than/i)
  })

  it('asks before deleting a chat, and keeps it when the student says keep', () => {
    mocks.assistant = assistant({
      conversations: [{ id: 'c9', title: 'Recursion help', updatedAt: '2026-11-29T10:00:00Z' }],
    })
    render(<AssistantDrawer />)
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Past chats' }))

    fireEvent.click(screen.getByRole('button', { name: 'Delete Recursion help' }))
    expect(mocks.assistant.removeConversation).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(screen.getByRole('button', { name: 'Recursion help' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Delete Recursion help' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete chat' }))
    expect(mocks.assistant.removeConversation).toHaveBeenCalledWith('c9')
  })

  it('starts a new chat', () => {
    render(<AssistantDrawer />)
    open()

    fireEvent.click(screen.getByRole('button', { name: 'New chat' }))

    expect(mocks.assistant.newChat).toHaveBeenCalled()
  })

  describe('on a phone', () => {
    const real = window.matchMedia
    beforeEach(() => {
      window.matchMedia = ((q: string) => ({
        matches: q.includes('max-width'),
        media: q,
        addEventListener: () => {},
        removeEventListener: () => {},
      })) as never
    })
    afterEach(() => {
      window.matchMedia = real
      document.body.querySelectorAll('[data-test-target]').forEach((el) => el.remove())
    })

    // Full screen, the drawer is a modal: Tab and screen readers stay inside it.
    it('keeps focus inside while it covers the screen, and frees the page when closed', () => {
      const pageButton = document.createElement('button')
      pageButton.textContent = 'Page'
      pageButton.dataset.testTarget = ''
      document.body.append(pageButton)
      render(<AssistantDrawer />)
      open()

      expect(screen.getByRole('dialog', { name: 'Noto' }).getAttribute('aria-modal')).toBe('true')
      expect(pageButton.closest('[inert]')).not.toBeNull()

      fireEvent.keyDown(window, { key: 'Escape' })
      expect(pageButton.closest('[inert]')).toBeNull()
    })

    it('leaves the page usable while it shares the screen with a control Noto points at', () => {
      const link = document.createElement('a')
      link.href = '/calendar'
      link.dataset.navItem = 'calendar'
      link.textContent = 'Calendar'
      link.dataset.testTarget = ''
      document.body.append(link)
      mocks.assistant = assistant({ pointTarget: 'calendar' })
      render(<AssistantDrawer />)
      open()

      expect(screen.queryByRole('dialog', { name: 'Noto' })).toBeNull()
      expect(link.closest('[inert]')).toBeNull()
    })

    it('moves to the other half when the control it points at scrolls into its half', async () => {
      const link = document.createElement('a')
      link.href = '/calendar'
      link.dataset.navItem = 'calendar'
      link.textContent = 'Calendar'
      link.dataset.testTarget = ''
      document.body.append(link)
      let rect = new DOMRect(0, 40, 200, 40)
      link.getBoundingClientRect = () => rect
      mocks.assistant = assistant({ pointTarget: 'calendar' })
      render(<AssistantDrawer />)
      open()
      const panel = () => screen.getByRole('complementary', { name: 'Noto' })
      expect(panel().className).toContain('max-md:top-1/2')

      rect = new DOMRect(0, window.innerHeight - 80, 200, 40)
      fireEvent.scroll(window)

      await waitFor(() => expect(panel().className).toContain('max-md:bottom-1/2'))
    })
  })

  describe('pointing', () => {
    afterEach(() => {
      document.body.querySelectorAll('[data-test-target]').forEach((el) => el.remove())
    })

    it('highlights the control Noto pointed at', () => {
      const link = document.createElement('a')
      link.href = '/calendar'
      link.textContent = 'Calendar'
      // As the sidebar marks it.
      link.dataset.navItem = 'calendar'
      link.dataset.testTarget = ''
      document.body.append(link)
      mocks.assistant = assistant({ pointTarget: 'calendar' })

      render(<AssistantDrawer />)

      expect(screen.getByTestId('point-at')).toBeTruthy()
    })

    const pointedReply = (overrides: Record<string, unknown> = {}) =>
      assistant({
        messages: [
          {
            key: 'q1',
            role: 'user',
            content: 'Where is the calendar?',
            steps: [],
            sources: [],
            points: [],
          },
          {
            key: 'a1',
            role: 'assistant',
            content: 'It is the Calendar link in the sidebar.',
            steps: [],
            sources: [],
            points: ['calendar'],
          },
        ],
        ...overrides,
      })

    it('names the control Noto pointed at, and rings it on the page on hover', () => {
      mocks.assistant = pointedReply()
      render(<AssistantDrawer />)
      open()

      const chip = screen.getByRole('link', { name: 'Open Calendar' })
      fireEvent.mouseEnter(chip)
      expect(mocks.assistant.pointAt).toHaveBeenCalledWith('calendar')
      fireEvent.mouseLeave(chip)
      expect(mocks.assistant.clearPoint).toHaveBeenCalled()
    })

    it('links to the page of the control, so it opens like any link', () => {
      mocks.assistant = pointedReply()
      render(<AssistantDrawer />)
      open()

      const link = screen.getByRole('link', { name: 'Open Calendar' })
      expect(link.getAttribute('href')).toBe('/calendar')
    })

    it('keeps the cursor in the search box on a phone, after the drawer closes', () => {
      const real = window.matchMedia
      window.matchMedia = ((q: string) => ({ matches: q.includes('max-width'), media: q })) as never
      try {
        const search = document.createElement('input')
        search.placeholder = 'Search posts or #tags'
        search.dataset.testTarget = ''
        document.body.append(search)
        mocks.assistant = pointedReply({
          messages: [
            {
              key: 'a1',
              role: 'assistant',
              content: 'Use search.',
              steps: [],
              sources: [],
              points: ['search_posts'],
            },
          ],
        })
        render(<AssistantDrawer />)
        // A tap focuses the Noto button, as in a browser.
        screen.getByRole('button', { name: /ask noto/i }).focus()
        open()

        fireEvent.click(screen.getByRole('button', { name: 'Open Search' }))

        expect(screen.queryByRole('complementary', { name: 'Noto' })).toBeNull()
        expect(document.activeElement).toBe(search)
      } finally {
        window.matchMedia = real
      }
    })

    it('puts the cursor in the search box when Noto pointed at it', () => {
      const search = document.createElement('input')
      search.placeholder = 'Search posts or #tags'
      search.dataset.testTarget = ''
      document.body.append(search)
      mocks.assistant = pointedReply({
        messages: [
          {
            key: 'a1',
            role: 'assistant',
            content: 'Use the search box.',
            steps: [],
            sources: [],
            points: ['search_posts'],
          },
        ],
      })
      render(<AssistantDrawer />)
      open()

      fireEvent.click(screen.getByRole('button', { name: 'Open Search' }))

      expect(document.activeElement).toBe(search)
    })

    it('labels the link by what it does, true whether or not the control is on this page', () => {
      mocks.assistant = pointedReply()
      render(<AssistantDrawer />)
      open()

      expect(screen.getByRole('link', { name: 'Open Calendar' }).textContent).toBe('Open Calendar')
      expect(screen.queryByText(/on this page:/i)).toBeNull()
    })

    it('waits for the reply to finish before showing the chip', () => {
      mocks.assistant = pointedReply({ isPending: true })
      render(<AssistantDrawer />)
      open()

      expect(screen.queryByRole('link', { name: 'Open Calendar' })).toBeNull()
    })

    it('keeps the drawer off the half of a phone screen where the control is', () => {
      const plus = document.createElement('a')
      plus.href = '/posts/new'
      plus.dataset.testTarget = ''
      plus.getBoundingClientRect = () =>
        ({ top: 10, bottom: 50, left: 300, right: 340, width: 40, height: 40 }) as DOMRect
      document.body.append(plus)
      mocks.assistant = assistant({ pointTarget: 'share_note' })
      render(<AssistantDrawer />)
      open()

      expect(drawer().className).toContain('max-md:top-1/2')
      expect(drawer().className).not.toContain('max-md:bottom-1/2')
    })

    it('says so when the control is not on this page', () => {
      mocks.assistant = assistant({ pointTarget: 'calendar' })
      render(<AssistantDrawer />)
      open()

      expect(
        screen.getByText(
          'Calendar isn’t on this screen. Open Calendar in the reply takes you there.',
        ),
      ).toBeTruthy()
      expect(screen.queryByTestId('point-at')).toBeNull()
    })
  })
})
