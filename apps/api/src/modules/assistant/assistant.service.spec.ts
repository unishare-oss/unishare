import { Test } from '@nestjs/testing'
import {
  BadRequestException,
  ConflictException,
  Logger,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import {
  AssistantService,
  DAILY_MESSAGE_LIMIT,
  TOOL_TIMEOUT_MS,
  type AssistantUser,
} from './assistant.service'
import { AssistantRepository } from './assistant.repository'
import { GeminiAgentService } from './gemini-agent.service'
import { AgentToolsService } from '@/modules/agent-tools/agent-tools.service'
import { AuditService } from '@/modules/audit/audit.service'

const STUDENT: AssistantUser = {
  id: 'u1',
  name: 'Ploy',
  isAnonymous: false,
  role: 'STUDENT',
  departmentId: 'd1',
  enrollmentYear: 2026,
  universityId: 'k',
  universityName: 'KMUTT',
}
const GUEST: AssistantUser = { ...STUDENT, id: 'g1', isAnonymous: true }
const CONVERSATION = { id: 'c1', ownerId: 'u1', title: 'New chat' }
const QUESTION_AT = new Date('2026-11-30T10:00:00Z')

async function* textStream(...deltas: string[]) {
  for (const delta of deltas) yield { type: 'text' as const, delta }
}

async function collect<T>(iterable: AsyncIterable<T>) {
  const out: T[] = []
  for await (const item of iterable) out.push(item)
  return out
}

describe('AssistantService', () => {
  let service: AssistantService
  let repo: Record<string, jest.Mock>
  let agent: { enabled: boolean; stream: jest.Mock }
  let tools: Record<string, jest.Mock>
  let audit: { record: jest.Mock }

  beforeEach(async () => {
    repo = {
      listConversations: jest.fn().mockResolvedValue([]),
      createConversation: jest.fn(),
      findConversation: jest.fn(),
      renameConversation: jest.fn(),
      deleteConversation: jest.fn(),
      listMessages: jest.fn().mockResolvedValue([]),
      recentMessages: jest.fn().mockResolvedValue([]),
      usedToday: jest.fn().mockResolvedValue(0),
      reserveMessage: jest.fn().mockResolvedValue(true),
      releaseMessage: jest.fn(),
      nameIfUntitled: jest.fn(),
      deleteMessage: jest.fn(),
      withdrawQuestion: jest.fn(),
      unfinishedActions: jest.fn().mockResolvedValue([]),
      profile: jest.fn(),
      createAction: jest.fn(),
      findPendingAction: jest.fn().mockResolvedValue(null),
      findAction: jest.fn(),
      claimAction: jest.fn(),
      finishAction: jest.fn(),
      decidedActionsSince: jest.fn().mockResolvedValue([]),
      listActions: jest.fn().mockResolvedValue([]),
      createSurface: jest.fn().mockResolvedValue({ id: 's1' }),
      deleteSurface: jest.fn().mockResolvedValue({ count: 1 }),
      listSurfaces: jest.fn().mockResolvedValue([]),
      addMessage: jest.fn().mockImplementation((_c, role) =>
        Promise.resolve({
          id: role === 'USER' ? 'm-user' : 'm-model',
          createdAt: QUESTION_AT,
        }),
      ),
    }
    agent = { enabled: true, stream: jest.fn().mockImplementation(() => textStream('Hi')) }
    tools = {
      geminiDeclarations: jest.fn().mockReturnValue([{ name: 'search_posts' }]),
      runForAssistant: jest.fn().mockResolvedValue({ result: { ok: true }, sources: [] }),
      labelFor: jest.fn().mockReturnValue('Searching posts…'),
      isWrite: jest.fn((name: string) => name === 'comment_on_post'),
      proposeWrite: jest.fn(),
      runConfirmed: jest.fn(),
      editableFor: jest.fn().mockReturnValue([]),
      iconFor: jest.fn().mockReturnValue(undefined),
      withEdits: jest.fn(),
    }
    audit = { record: jest.fn() }

    const module = await Test.createTestingModule({
      providers: [
        AssistantService,
        { provide: AssistantRepository, useValue: repo },
        { provide: GeminiAgentService, useValue: agent },
        { provide: AgentToolsService, useValue: tools },
        { provide: AuditService, useValue: audit },
      ],
    }).compile()
    service = module.get(AssistantService)
  })

  describe('conversations belong to their owner', () => {
    it('lists only the student’s own conversations', async () => {
      await service.listConversations(STUDENT)
      expect(repo.listConversations).toHaveBeenCalledWith('u1')
    })

    it.each([
      ['getMessages', (s: AssistantService) => s.getMessages('c1', STUDENT)],
      ['rename', (s: AssistantService) => s.rename('c1', STUDENT, 'Exams')],
      ['remove', (s: AssistantService) => s.remove('c1', STUDENT)],
      ['listSurfaces', (s: AssistantService) => s.listSurfaces('c1', STUDENT)],
    ])('%s answers 404 for a conversation the student does not own', async (_name, call) => {
      repo.findConversation.mockResolvedValue(null)

      await expect(call(service)).rejects.toThrow(NotFoundException)
      expect(repo.findConversation).toHaveBeenCalledWith('c1', 'u1')
      expect(repo.renameConversation).not.toHaveBeenCalled()
      expect(repo.deleteConversation).not.toHaveBeenCalled()
    })

    it('says which controls each saved reply pointed at, so the drawer can point again', async () => {
      repo.findConversation.mockResolvedValue(CONVERSATION)
      repo.listMessages.mockResolvedValue([
        {
          id: 'm1',
          role: 'USER',
          content: 'Where is the calendar?',
          parts: null,
          createdAt: QUESTION_AT,
        },
        {
          id: 'm2',
          role: 'MODEL',
          content: 'It is the Calendar link in the sidebar.',
          parts: [
            {
              role: 'model',
              parts: [{ functionCall: { name: 'point_at', args: { target: 'calendar' } } }],
            },
            {
              role: 'user',
              parts: [
                {
                  functionResponse: {
                    name: 'point_at',
                    response: { result: { pointed: 'calendar' } },
                  },
                },
              ],
            },
            { role: 'model', parts: [{ text: 'It is the Calendar link in the sidebar.' }] },
          ],
          createdAt: QUESTION_AT,
        },
      ])

      const messages = await service.getMessages('c1', STUDENT)

      expect(messages).toEqual([
        {
          id: 'm1',
          role: 'USER',
          content: 'Where is the calendar?',
          createdAt: QUESTION_AT,
          pointedAt: [],
        },
        {
          id: 'm2',
          role: 'MODEL',
          content: 'It is the Calendar link in the sidebar.',
          createdAt: QUESTION_AT,
          pointedAt: ['calendar'],
        },
      ])
    })

    // A point_at past the step limit was answered with an error and never shown, so a reload
    // must not bring it back.
    it('brings back only the pointing that ran, not a call cut off by the step limit', async () => {
      repo.findConversation.mockResolvedValue(CONVERSATION)
      repo.listMessages.mockResolvedValue([
        {
          id: 'm2',
          role: 'MODEL',
          content: 'Here.',
          parts: [
            {
              role: 'model',
              parts: [
                { functionCall: { name: 'point_at', args: { target: 'saved' } } },
                { functionCall: { name: 'point_at', args: { target: 'calendar' } } },
              ],
            },
            {
              role: 'user',
              parts: [
                {
                  functionResponse: {
                    name: 'point_at',
                    response: { result: { pointed: 'saved' } },
                  },
                },
                {
                  functionResponse: {
                    name: 'point_at',
                    response: { error: 'Step limit reached. Answer with what you have.' },
                  },
                },
              ],
            },
          ],
          createdAt: QUESTION_AT,
        },
      ])

      const [message] = await service.getMessages('c1', STUDENT)

      expect(message.pointedAt).toEqual(['saved'])
    })

    it('renames by title alone, so a message saved at the same moment keeps its place in the list', async () => {
      repo.findConversation.mockResolvedValue({
        ...CONVERSATION,
        updatedAt: new Date('2026-11-29'),
      })

      await service.rename('c1', STUDENT, '  Exam prep ')

      // No updatedAt passed back: writing an earlier value would undo a newer message's bump.
      expect(repo.renameConversation).toHaveBeenCalledWith('c1', 'Exam prep')
    })

    it('renames and deletes the owner’s conversation', async () => {
      repo.findConversation.mockResolvedValue(CONVERSATION)

      await service.rename('c1', STUDENT, '  Exam prep  ')
      await service.remove('c1', STUDENT)

      expect(repo.renameConversation.mock.calls[0].slice(0, 2)).toEqual(['c1', 'Exam prep'])
      expect(repo.deleteConversation).toHaveBeenCalledWith('c1')
    })

    it('creates a conversation owned by the student', async () => {
      repo.createConversation.mockResolvedValue(CONVERSATION)
      await service.createConversation(STUDENT)
      expect(repo.createConversation).toHaveBeenCalledWith('u1')
    })
  })

  describe('guests', () => {
    it.each([
      ['listConversations', (s: AssistantService) => s.listConversations(GUEST)],
      ['createConversation', (s: AssistantService) => s.createConversation(GUEST)],
      ['getMessages', (s: AssistantService) => s.getMessages('c1', GUEST)],
      ['status', (s: AssistantService) => s.status(GUEST)],
    ])('%s answers 403 for a guest', async (_name, call) => {
      await expect(call(service)).rejects.toThrow(ForbiddenException)
    })

    it('sending answers 403 for a guest', async () => {
      await expect(collect(service.sendMessage('c1', GUEST, 'hi'))).rejects.toThrow(
        ForbiddenException,
      )
    })
  })

  describe('userFromSession', () => {
    it('loads the student’s role, department, year and university for the tools and the prompt', async () => {
      repo.profile.mockResolvedValue({
        role: 'STUDENT',
        departmentId: 'd1',
        enrollmentYear: 2026,
        universityId: 'k',
        university: { name: "King Mongkut's University of Technology Thonburi" },
      })

      await expect(
        service.userFromSession({ id: 'u1', name: 'Ploy', isAnonymous: false }),
      ).resolves.toEqual({
        id: 'u1',
        name: 'Ploy',
        isAnonymous: false,
        role: 'STUDENT',
        departmentId: 'd1',
        enrollmentYear: 2026,
        universityId: 'k',
        universityName: "King Mongkut's University of Technology Thonburi",
      })
      expect(repo.profile).toHaveBeenCalledWith('u1')
    })

    it('leaves the university out when the student has none', async () => {
      repo.profile.mockResolvedValue({
        role: 'STUDENT',
        departmentId: null,
        enrollmentYear: null,
        universityId: null,
        university: null,
      })
      await expect(service.userFromSession({ id: 'u1', name: 'Ploy' })).resolves.toMatchObject({
        universityName: null,
        universityId: null,
      })
    })
  })

  describe('status', () => {
    it('reports whether the Assistant is on and how many messages are left today', async () => {
      repo.usedToday.mockResolvedValue(12)

      await expect(service.status(STUDENT)).resolves.toEqual({
        enabled: true,
        remainingToday: DAILY_MESSAGE_LIMIT - 12,
      })
      const [ownerId, day]: [string, Date] = repo.usedToday.mock.calls[0]
      expect(ownerId).toBe('u1')
      expect(day.getUTCHours()).toBe(0)
      expect(day.getUTCMinutes()).toBe(0)
    })

    it('reports the Assistant as off when there is no key', async () => {
      agent.enabled = false
      await expect(service.status(STUDENT)).resolves.toMatchObject({ enabled: false })
    })
  })

  describe('sendMessage', () => {
    beforeEach(() => repo.findConversation.mockResolvedValue(CONVERSATION))

    it('has a daily limit of 50 messages', () => {
      expect(DAILY_MESSAGE_LIMIT).toBe(50)
    })

    it('answers 503 when the Assistant is turned off', async () => {
      agent.enabled = false
      await expect(collect(service.sendMessage('c1', STUDENT, 'hi'))).rejects.toThrow(
        ServiceUnavailableException,
      )
      expect(repo.addMessage).not.toHaveBeenCalled()
    })

    it('answers 404 for a conversation the student does not own', async () => {
      repo.findConversation.mockResolvedValue(null)
      await expect(collect(service.sendMessage('c1', STUDENT, 'hi'))).rejects.toThrow(
        NotFoundException,
      )
      expect(repo.addMessage).not.toHaveBeenCalled()
    })

    it('answers 429 with a clear message once 50 messages were sent today', async () => {
      repo.reserveMessage.mockResolvedValue(false)

      const promise = collect(service.sendMessage('c1', STUDENT, 'hi'))

      await expect(promise).rejects.toThrow(HttpException)
      await promise.catch((err: HttpException) => {
        expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS)
        expect(err.message).toMatch(/limit/i)
        expect(err.message).toMatch(/tomorrow/i)
      })
      expect(repo.addMessage).not.toHaveBeenCalled()
    })

    it('takes one of today’s messages from a count that deleting a chat does not lower', async () => {
      await collect(service.sendMessage('c1', STUDENT, 'hi'))

      const [ownerId, day, limit]: [string, Date, number] = repo.reserveMessage.mock.calls[0]
      expect(ownerId).toBe('u1')
      expect(day.getUTCHours()).toBe(0)
      expect(limit).toBe(DAILY_MESSAGE_LIMIT)
      expect(repo.reserveMessage.mock.invocationCallOrder[0]).toBeLessThan(
        repo.addMessage.mock.invocationCallOrder[0],
      )

      await service.remove('c1', STUDENT)
      expect(repo.releaseMessage).not.toHaveBeenCalled()
    })

    it('streams the reply and saves both messages', async () => {
      agent.stream.mockImplementation(() => textStream('Hel', 'lo', '!'))

      const events = await collect(service.sendMessage('c1', STUDENT, 'Hello'))

      expect(events).toEqual([
        { type: 'text', delta: 'Hel' },
        { type: 'text', delta: 'lo' },
        { type: 'text', delta: '!' },
        { type: 'done', messageId: 'm-model' },
      ])
      expect(repo.addMessage).toHaveBeenNthCalledWith(1, 'c1', 'USER', 'Hello')
      expect(repo.addMessage).toHaveBeenNthCalledWith(2, 'c1', 'MODEL', 'Hello!')
    })

    it('sends the last 30 messages to Gemini, oldest first, with a system prompt naming the student', async () => {
      repo.recentMessages.mockResolvedValue([
        { role: 'USER', content: 'first' },
        { role: 'MODEL', content: 'answer' },
        { role: 'USER', content: 'Hello' },
      ])

      await collect(service.sendMessage('c1', STUDENT, 'Hello'))

      expect(repo.recentMessages).toHaveBeenCalledWith('c1', 30, QUESTION_AT)
      const [history, prompt] = agent.stream.mock.calls[0]
      expect(history).toEqual([
        { role: 'user', parts: [{ text: 'first' }] },
        { role: 'model', parts: [{ text: 'answer' }] },
        { role: 'user', parts: [{ text: 'Hello' }] },
      ])
      expect(prompt).toContain('Ploy')
      expect(prompt).toContain('KMUTT')
    })

    it('answers this question even when another tab sent one into the same chat just after', async () => {
      await collect(service.sendMessage('c1', STUDENT, 'Hello'))
      // History stops at this message, so a later question from another tab is not the last turn.
      expect(repo.recentMessages).toHaveBeenCalledWith('c1', 30, QUESTION_AT)
    })

    it('names a new conversation from its first message, unless it was renamed meanwhile', async () => {
      await collect(service.sendMessage('c1', STUDENT, '  When is my discrete maths midterm?  '))
      expect(repo.renameConversation).not.toHaveBeenCalled()
      expect(repo.nameIfUntitled).toHaveBeenCalledWith(
        'c1',
        'When is my discrete maths midterm?',
        'New chat',
      )
    })

    it('shortens a long first message to a title of at most 60 characters', async () => {
      const text =
        'Can you explain the difference between a linked list and an array with examples please'
      await collect(service.sendMessage('c1', STUDENT, text))

      const title: string = repo.nameIfUntitled.mock.calls[0][1]
      expect(title.length).toBeLessThanOrEqual(60)
      expect(text.startsWith(title.replace(/…$/, ''))).toBe(true)
    })

    it('never cuts an emoji in half when shortening the title', async () => {
      const text = `${'a'.repeat(58)}😀${'b'.repeat(20)}`
      await collect(service.sendMessage('c1', STUDENT, text))

      const title: string = repo.nameIfUntitled.mock.calls[0][1]
      expect(title.length).toBeLessThanOrEqual(60)
      expect(title).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/)
    })

    it('keeps a title the student already chose', async () => {
      repo.findConversation.mockResolvedValue({ ...CONVERSATION, title: 'Exam prep' })
      await collect(service.sendMessage('c1', STUDENT, 'hi'))
      expect(repo.nameIfUntitled).not.toHaveBeenCalled()
    })

    it('lets Gemini call the read tools as the student, in their university', async () => {
      await collect(service.sendMessage('c1', STUDENT, 'Find stack notes'))

      const [, , , toolset] = agent.stream.mock.calls[0]
      expect(toolset.declarations).toEqual([{ name: 'search_posts' }])
      await toolset.run('search_posts', { query: 'stack' })
      expect(tools.runForAssistant).toHaveBeenCalledWith(
        {
          user: { id: 'u1', role: 'STUDENT', departmentId: 'd1', enrollmentYear: 2026 },
          scope: { kind: 'university', universityId: 'k' },
        },
        'search_posts',
        { query: 'stack' },
      )
      expect(toolset.label('search_posts', {})).toBe('Searching posts…')
    })

    it('streams tool status and sources, and saves the function calls with the reply', async () => {
      const turns = [
        { role: 'model', parts: [{ functionCall: { name: 'search_posts', args: {} } }] },
        { role: 'user', parts: [{ functionResponse: { name: 'search_posts', response: {} } }] },
        { role: 'model', parts: [{ text: 'Found one.' }] },
      ]
      agent.stream.mockImplementation(async function* () {
        yield { type: 'tool_call' as const, name: 'search_posts', label: 'Searching posts…' }
        yield { type: 'sources' as const, posts: [{ id: 'p1', title: 'Stacks' }] }
        yield { type: 'text' as const, delta: 'Found one.' }
        yield { type: 'turns' as const, contents: turns }
      })

      const events = await collect(service.sendMessage('c1', STUDENT, 'stack?'))

      expect(events).toEqual([
        { type: 'tool_call', name: 'search_posts', label: 'Searching posts…' },
        { type: 'sources', posts: [{ id: 'p1', title: 'Stacks' }] },
        { type: 'text', delta: 'Found one.' },
        { type: 'done', messageId: 'm-model' },
      ])
      expect(repo.addMessage).toHaveBeenLastCalledWith('c1', 'MODEL', 'Found one.', turns)
    })

    it('replays saved function calls in the history of the next turn', async () => {
      const turns = [
        { role: 'model', parts: [{ functionCall: { name: 'search_posts', args: {} } }] },
        { role: 'user', parts: [{ functionResponse: { name: 'search_posts', response: {} } }] },
        { role: 'model', parts: [{ text: 'Found one.' }] },
      ]
      repo.recentMessages.mockResolvedValue([
        { role: 'USER', content: 'stack?', parts: null },
        { role: 'MODEL', content: 'Found one.', parts: turns },
        { role: 'USER', content: 'thanks', parts: null },
      ])

      await collect(service.sendMessage('c1', STUDENT, 'thanks'))

      expect(agent.stream.mock.calls[0][0]).toEqual([
        { role: 'user', parts: [{ text: 'stack?' }] },
        ...turns,
        { role: 'user', parts: [{ text: 'thanks' }] },
      ])
    })

    it('starts the history with a student message when the window opens on a reply', async () => {
      const turns = [
        { role: 'model', parts: [{ functionCall: { name: 'search_posts', args: {} } }] },
        { role: 'user', parts: [{ functionResponse: { name: 'search_posts', response: {} } }] },
        { role: 'model', parts: [{ text: 'Found one.' }] },
      ]
      repo.recentMessages.mockResolvedValue([
        { role: 'MODEL', content: 'Found one.', parts: turns },
        { role: 'USER', content: 'thanks', parts: null },
      ])

      await collect(service.sendMessage('c1', STUDENT, 'thanks'))

      expect(agent.stream.mock.calls[0][0]).toEqual([{ role: 'user', parts: [{ text: 'thanks' }] }])
    })

    it('leaves out saved turns that have no parts, which Gemini would refuse', async () => {
      repo.recentMessages.mockResolvedValue([
        { role: 'USER', content: 'something blocked', parts: null },
        {
          role: 'MODEL',
          content: "I can't help with that.",
          parts: [{ role: 'model', parts: [] }],
        },
        { role: 'USER', content: 'ok', parts: null },
      ])

      await collect(service.sendMessage('c1', STUDENT, 'ok'))

      expect(agent.stream.mock.calls[0][0]).toEqual([
        { role: 'user', parts: [{ text: 'something blocked' }] },
        { role: 'model', parts: [{ text: "I can't help with that." }] },
        { role: 'user', parts: [{ text: 'ok' }] },
      ])
    })

    it('gives the message back when getting ready to ask Gemini fails', async () => {
      repo.recentMessages.mockRejectedValue(new Error('db down'))

      await expect(collect(service.sendMessage('c1', STUDENT, 'hi'))).rejects.toThrow('db down')

      expect(repo.withdrawQuestion).toHaveBeenCalledWith('m-user', 'u1', expect.any(Date))
    })

    // Lookups cost Gemini calls and reads (explain_post is an LLM call of its own), so once one
    // ran the question is taken back but the day's message stays used.
    it('takes the question back but keeps the message used when Gemini fails after looking things up', async () => {
      agent.stream.mockImplementation(async function* () {
        yield { type: 'tool_call' as const, name: 'search_posts', label: 'Searching posts…' }
        yield { type: 'sources' as const, posts: [{ id: 'p1', title: 'Week 1' }] }
        throw new ServiceUnavailableException('busy')
      })

      await expect(collect(service.sendMessage('c1', STUDENT, 'hi'))).rejects.toThrow('busy')

      expect(repo.deleteMessage).toHaveBeenCalledWith('m-user')
      expect(repo.withdrawQuestion).not.toHaveBeenCalled()
    })

    it('keeps the message used when the student stops the reply before any words', async () => {
      const abort = new AbortController()
      agent.stream.mockImplementation(async function* () {
        yield* []
        abort.abort()
        throw new ServiceUnavailableException('The Assistant is not available right now')
      })

      await expect(collect(service.sendMessage('c1', STUDENT, 'hi', abort.signal))).rejects.toThrow(
        ServiceUnavailableException,
      )

      expect(repo.deleteMessage).toHaveBeenCalledWith('m-user')
      expect(repo.withdrawQuestion).not.toHaveBeenCalled()
    })

    it('keeps the message when Gemini proposed an action before failing, since its card is shown', async () => {
      agent.stream.mockImplementation(async function* () {
        yield { type: 'action' as const, id: 'a1', summary: 'Save Week 1' }
        throw new ServiceUnavailableException('busy')
      })

      await expect(collect(service.sendMessage('c1', STUDENT, 'hi'))).rejects.toThrow('busy')

      expect(repo.withdrawQuestion).not.toHaveBeenCalled()
    })

    // Cards are shown under the reply saved after them; without a row of its own, this turn's card
    // would show under the next reply after a reload.
    it('saves an interrupted reply for a turn that showed a card before any words', async () => {
      agent.stream.mockImplementation(async function* () {
        yield { type: 'action' as const, id: 'a1', summary: 'Save Week 1' }
        throw new ServiceUnavailableException('busy')
      })

      await expect(collect(service.sendMessage('c1', STUDENT, 'hi'))).rejects.toThrow('busy')

      expect(repo.addMessage).toHaveBeenCalledWith('c1', 'MODEL', '(interrupted)')
    })

    it('ends the history with this question, even when another was saved in the same millisecond', async () => {
      repo.recentMessages.mockResolvedValue([
        { id: 'm0', role: 'USER', content: 'earlier', createdAt: new Date('2026-11-30T09:00:00Z') },
        { id: 'm9', role: 'MODEL', content: 'answer', createdAt: new Date('2026-11-30T09:00:05Z') },
        { id: 'm-other', role: 'USER', content: 'from the other tab', createdAt: QUESTION_AT },
        { id: 'm-user', role: 'USER', content: 'Hello', createdAt: QUESTION_AT },
      ])

      await collect(service.sendMessage('c1', STUDENT, 'Hello'))

      const history = agent.stream.mock.calls[0][0]
      expect(history.at(-1)).toEqual({ role: 'user', parts: [{ text: 'Hello' }] })
      expect(JSON.stringify(history)).not.toContain('from the other tab')
    })

    it('gives the message back when Gemini fails before answering', async () => {
      agent.stream.mockImplementation(async function* () {
        yield* []
        throw new ServiceUnavailableException('busy')
      })
      await expect(collect(service.sendMessage('c1', STUDENT, 'hi'))).rejects.toThrow('busy')

      expect(repo.withdrawQuestion).toHaveBeenCalledWith(
        'm-user',
        'u1',
        repo.reserveMessage.mock.calls[0][1],
      )
    })

    it('keeps the message once Gemini has started answering', async () => {
      agent.stream.mockImplementation(async function* () {
        yield { type: 'text' as const, delta: 'Half' }
        throw new ServiceUnavailableException('busy')
      })
      await expect(collect(service.sendMessage('c1', STUDENT, 'hi'))).rejects.toThrow('busy')

      expect(repo.withdrawQuestion).not.toHaveBeenCalled()
    })

    // The reply is saved after it has streamed; a failed save must not lose it or the slot.
    const modelSaveFails = (times: number) => {
      let left = times
      repo.addMessage.mockImplementation((_c: string, role: string) => {
        if (role === 'MODEL' && left-- > 0) return Promise.reject(new Error('db down'))
        return Promise.resolve({
          id: role === 'USER' ? 'm-user' : 'm-model',
          createdAt: QUESTION_AT,
        })
      })
    }

    it('saves a finished reply on a second try, without asking Gemini again', async () => {
      modelSaveFails(1)

      const events = await collect(service.sendMessage('c1', STUDENT, 'hi'))

      expect(events.at(-1)).toEqual({ type: 'done', messageId: 'm-model' })
      const replySaves = repo.addMessage.mock.calls.filter((c) => c[1] === 'MODEL')
      expect(replySaves).toHaveLength(2)
      expect(replySaves[1][2]).toBe('Hi')
      expect(agent.stream).toHaveBeenCalledTimes(1)
      expect(repo.withdrawQuestion).not.toHaveBeenCalled()
    })

    it('takes the question back when a finished reply can’t be saved at all', async () => {
      modelSaveFails(10)

      await expect(collect(service.sendMessage('c1', STUDENT, 'hi'))).rejects.toThrow('db down')

      // Two tries of the finished reply, and no "(interrupted)" copy of a reply that finished.
      const replySaves = repo.addMessage.mock.calls.filter((c) => c[1] === 'MODEL')
      expect(replySaves.map((c) => c[2])).toEqual(['Hi', 'Hi'])
      expect(repo.withdrawQuestion).toHaveBeenCalledWith('m-user', 'u1', expect.any(Date))
    })

    it('keeps the question when the reply can’t be saved but its action card was shown', async () => {
      modelSaveFails(10)
      agent.stream.mockImplementation(async function* () {
        yield { type: 'action' as const, id: 'a1', summary: 'Save Week 1' }
        yield { type: 'text' as const, delta: 'Confirm it on the card.' }
      })

      await expect(collect(service.sendMessage('c1', STUDENT, 'hi'))).rejects.toThrow('db down')

      expect(repo.withdrawQuestion).not.toHaveBeenCalled()
    })

    it('tells Gemini which page the student is on', async () => {
      await collect(
        service.sendMessage('c1', STUDENT, 'explain this', undefined, {
          route: '/posts/abc',
          postId: 'abc',
        }),
      )
      expect(agent.stream.mock.calls[0][1]).toContain(
        'The student is on /posts/abc, viewing post abc',
      )
    })

    it('never passes a chat page to Gemini', async () => {
      await collect(
        service.sendMessage('c1', STUDENT, 'hi', undefined, { route: '/chat/room-1', postId: 'x' }),
      )
      expect(agent.stream.mock.calls[0][1]).not.toContain('The student is on')
    })

    it('saves the partial reply marked "(interrupted)" when the stream fails midway', async () => {
      agent.stream.mockImplementation(async function* () {
        yield { type: 'text' as const, delta: 'Half an ans' }
        throw new Error('connection reset')
      })

      await expect(collect(service.sendMessage('c1', STUDENT, 'hi'))).rejects.toThrow()

      expect(repo.addMessage).toHaveBeenLastCalledWith('c1', 'MODEL', 'Half an ans (interrupted)')
    })

    it('saves the partial reply when the student presses Stop', async () => {
      agent.stream.mockImplementation(() => textStream('one ', 'two ', 'three'))
      const iterator = service.sendMessage('c1', STUDENT, 'hi')[Symbol.asyncIterator]()

      await iterator.next()
      await iterator.return?.(undefined)

      expect(repo.addMessage).toHaveBeenLastCalledWith('c1', 'MODEL', 'one (interrupted)')
    })
  })

  describe('surfaces', () => {
    const SURFACE = {
      kind: 'practice_quiz' as const,
      messages: [{ version: '1.0', createSurface: { surfaceId: 'practice-quiz' } }],
      answers: [{ correct: 1, correctLabel: 'B', explanation: 'Because' }],
    }

    beforeEach(() => repo.findConversation.mockResolvedValue(CONVERSATION))

    async function toolset() {
      await collect(service.sendMessage('c1', STUDENT, 'quiz me'))
      return agent.stream.mock.calls[0][3]
    }

    it('saves a surface a tool drew and gives it its id, so it can be drawn again', async () => {
      tools.runForAssistant.mockResolvedValue({
        result: { shown: 'practice quiz' },
        sources: [],
        surface: SURFACE,
      })

      const outcome = await (await toolset()).run('practice_quiz', { postId: 'p1' })

      expect(repo.createSurface).toHaveBeenCalledWith({ conversationId: 'c1', ...SURFACE })
      expect(outcome.surface).toEqual({ ...SURFACE, id: 's1' })
      expect(outcome.result).toEqual({ shown: 'practice quiz' })
    })

    it('tells Gemini nothing was shown when the surface cannot be saved', async () => {
      tools.runForAssistant.mockResolvedValue({
        result: { shown: 'practice quiz' },
        sources: [],
        surface: SURFACE,
      })
      repo.createSurface.mockRejectedValue(new Error('db down'))

      const outcome = await (await toolset()).run('practice_quiz', { postId: 'p1' })

      expect(outcome.surface).toBeUndefined()
      expect(outcome.result).toEqual({ error: expect.stringMatching(/could not be shown/) })
    })

    it('saves nothing for a result with no surface', async () => {
      await (await toolset()).run('search_posts', { query: 'stack' })
      expect(repo.createSurface).not.toHaveBeenCalled()
    })

    it('keeps the question when a reply showed only a surface and then failed', async () => {
      agent.stream.mockImplementation(async function* () {
        yield { type: 'surface', id: 's1', ...SURFACE }
        throw new Error('Gemini dropped')
      })

      await expect(collect(service.sendMessage('c1', STUDENT, 'quiz me'))).rejects.toThrow()

      // The surface belongs to this question, so the question is not taken back.
      expect(repo.withdrawQuestion).not.toHaveBeenCalled()
      expect(repo.deleteMessage).not.toHaveBeenCalled()
    })

    describe('a function that takes too long', () => {
      beforeEach(() => {
        jest.useFakeTimers()
        jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
      })
      afterEach(() => {
        jest.useRealTimers()
        jest.restoreAllMocks()
      })

      const startMessage = async () => {
        const stream = service.sendMessage('c1', STUDENT, 'quiz me')
        // The first pull runs the checks and starts the reply; the toolset is then in hand.
        await stream.next()
        return agent.stream.mock.calls[0][3]
      }

      it('tells Gemini it timed out instead of waiting for it', async () => {
        tools.runForAssistant.mockReturnValue(new Promise(() => undefined))
        const toolset = await startMessage()

        const pending = toolset.run('practice_quiz', { postId: 'p1' })
        await jest.advanceTimersByTimeAsync(TOOL_TIMEOUT_MS)

        await expect(pending).resolves.toEqual({
          result: { error: expect.stringMatching(/took too long/) },
          sources: [],
        })
      })

      it('does not keep a surface that finishes after the deadline, since nobody saw it', async () => {
        let finish: (outcome: unknown) => void = () => undefined
        tools.runForAssistant.mockReturnValue(new Promise((resolve) => (finish = resolve)))
        const toolset = await startMessage()

        const pending = toolset.run('practice_quiz', { postId: 'p1' })
        await jest.advanceTimersByTimeAsync(TOOL_TIMEOUT_MS)
        await pending
        finish({ result: { shown: 'practice quiz' }, sources: [], surface: SURFACE })
        await jest.advanceTimersByTimeAsync(0)

        expect(repo.createSurface).not.toHaveBeenCalled()
      })

      it('removes a surface that was still being saved when the deadline passed', async () => {
        tools.runForAssistant.mockResolvedValue({
          result: { shown: 'practice quiz' },
          sources: [],
          surface: SURFACE,
        })
        // The insert commits only after Gemini has been told it timed out.
        repo.createSurface.mockImplementation(
          () =>
            new Promise((resolve) =>
              setTimeout(() => resolve({ id: 's1' }), TOOL_TIMEOUT_MS + 500),
            ),
        )
        const toolset = await startMessage()

        const pending = toolset.run('practice_quiz', { postId: 'p1' })
        await jest.advanceTimersByTimeAsync(TOOL_TIMEOUT_MS + 1000)
        await pending

        expect(repo.deleteSurface).toHaveBeenCalledWith('s1')
      })

      it('keeps a surface that was saved in time', async () => {
        tools.runForAssistant.mockResolvedValue({
          result: { shown: 'practice quiz' },
          sources: [],
          surface: SURFACE,
        })
        const toolset = await startMessage()

        await toolset.run('practice_quiz', { postId: 'p1' })

        expect(repo.deleteSurface).not.toHaveBeenCalled()
      })

      it('makes no card for a write that was checked after the deadline', async () => {
        tools.isWrite.mockReturnValue(true)
        tools.proposeWrite.mockImplementation(
          () =>
            new Promise((resolve) =>
              setTimeout(
                () =>
                  resolve({
                    ok: true,
                    tool: 'comment_on_post',
                    args: { postId: 'p1', body: 'x' },
                    summary: 'Comment',
                    confirmLabel: 'Post comment',
                    targetType: 'post',
                    targetId: 'p1',
                  }),
                TOOL_TIMEOUT_MS + 500,
              ),
            ),
        )
        const toolset = await startMessage()

        const pending = toolset.run('comment_on_post', { postId: 'p1', body: 'x' })
        await jest.advanceTimersByTimeAsync(TOOL_TIMEOUT_MS + 1000)
        await pending

        expect(repo.createAction).not.toHaveBeenCalled()
      })

      it('cancels a card that was being saved when the deadline passed, so it never shows', async () => {
        tools.isWrite.mockReturnValue(true)
        tools.proposeWrite.mockResolvedValue({
          ok: true,
          tool: 'comment_on_post',
          args: { postId: 'p1', body: 'x' },
          summary: 'Comment',
          confirmLabel: 'Post comment',
          targetType: 'post',
          targetId: 'p1',
        })
        repo.createAction.mockImplementation(
          () =>
            new Promise((resolve) =>
              setTimeout(() => resolve({ id: 'a9' }), TOOL_TIMEOUT_MS + 500),
            ),
        )
        repo.claimAction.mockResolvedValue(true)
        const toolset = await startMessage()

        const pending = toolset.run('comment_on_post', { postId: 'p1', body: 'x' })
        await jest.advanceTimersByTimeAsync(TOOL_TIMEOUT_MS + 1000)
        const outcome = await pending

        // Nobody was shown it, and left waiting it would block the next ask for the same thing.
        expect(repo.claimAction).toHaveBeenCalledWith('a9', 'CANCELLED')
        expect(outcome.result).toEqual({ error: expect.stringMatching(/took too long/) })
      })

      it('leaves a function that answers in time alone, and says how long it took', async () => {
        const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
        tools.runForAssistant.mockResolvedValue({
          result: { shown: 'practice quiz' },
          sources: [],
          surface: SURFACE,
        })
        const toolset = await startMessage()

        const outcome = await toolset.run('practice_quiz', { postId: 'p1' })

        expect(outcome.surface).toEqual({ ...SURFACE, id: 's1' })
        expect(log).toHaveBeenCalledWith(expect.stringMatching(/tool practice_quiz took \d+ ms/))
      })

      it('does not wait out the full deadline for one that fails', async () => {
        tools.runForAssistant.mockRejectedValue(new Error('boom'))
        const toolset = await startMessage()

        await expect(toolset.run('practice_quiz', { postId: 'p1' })).rejects.toThrow('boom')
      })
    })

    it('lists the chat surfaces of a chat the student owns', async () => {
      repo.listSurfaces.mockResolvedValue([{ id: 's1', ...SURFACE, createdAt: QUESTION_AT }])
      await expect(service.listSurfaces('c1', STUDENT)).resolves.toEqual([
        { id: 's1', ...SURFACE, createdAt: QUESTION_AT },
      ])
      expect(repo.listSurfaces).toHaveBeenCalledWith('c1')
    })
  })

  describe('actions (US-43)', () => {
    const CTX = {
      user: { id: 'u1', role: 'STUDENT', departmentId: 'd1', enrollmentYear: 2026 },
      scope: { kind: 'university', universityId: 'k' },
    }
    const ACTION = {
      id: 'a1',
      ownerId: 'u1',
      tool: 'comment_on_post',
      args: { postId: 'p1', body: 'Thanks!' },
      summary: 'Comment "Thanks!" on Week 1',
      targetType: 'post',
      targetId: 'p1',
      status: 'PENDING',
    }

    beforeEach(() => repo.findConversation.mockResolvedValue(CONVERSATION))

    async function toolsetFromAMessage() {
      await collect(service.sendMessage('c1', STUDENT, 'comment thanks on week 1'))
      return agent.stream.mock.calls[0][3]
    }

    const BODY_FIELD = {
      key: 'body',
      label: 'Comment',
      maxLength: 2000,
      required: true,
      multiline: true,
      value: 'Thanks!',
    }

    it('saves a write Gemini asks for as a pending action, without running it', async () => {
      tools.proposeWrite.mockResolvedValue({
        ok: true,
        tool: 'comment_on_post',
        args: { postId: 'p1', body: 'Thanks!' },
        summary: 'Comment "Thanks!" on Week 1',
        confirmLabel: 'Post comment',
        targetType: 'post',
        targetId: 'p1',
      })
      tools.editableFor.mockReturnValue([BODY_FIELD])
      repo.createAction.mockResolvedValue({ id: 'a1' })
      const toolset = await toolsetFromAMessage()

      const outcome = await toolset.run('comment_on_post', { postId: 'p1', body: 'Thanks!' })

      expect(tools.proposeWrite).toHaveBeenCalledWith(CTX, 'comment_on_post', {
        postId: 'p1',
        body: 'Thanks!',
      })
      expect(repo.createAction).toHaveBeenCalledWith({
        conversationId: 'c1',
        ownerId: 'u1',
        tool: 'comment_on_post',
        args: { postId: 'p1', body: 'Thanks!' },
        summary: 'Comment "Thanks!" on Week 1',
        confirmLabel: 'Post comment',
        targetType: 'post',
        targetId: 'p1',
      })
      expect(tools.runConfirmed).not.toHaveBeenCalled()
      expect(tools.runForAssistant).not.toHaveBeenCalled()
      // The card says what its button does, and offers the comment's words to change.
      expect(outcome.action).toEqual({
        id: 'a1',
        summary: 'Comment "Thanks!" on Week 1',
        confirmLabel: 'Post comment',
        editable: [BODY_FIELD],
      })
      // No icon for a comment; the button is words only.
      expect(outcome.action?.confirmIcon).toBeUndefined()
      expect(tools.editableFor).toHaveBeenCalledWith('comment_on_post', {
        postId: 'p1',
        body: 'Thanks!',
      })
      expect(outcome.result).toMatchObject({ status: 'pending_confirmation', actionId: 'a1' })
    })

    it('gives a reaction card the icon of the reaction, so the button shows what it will do', async () => {
      tools.proposeWrite.mockResolvedValue({
        ok: true,
        tool: 'react_to_post',
        args: { postId: 'p1', type: 'LOVE' },
        summary: 'React Love to Week 1',
        confirmLabel: 'React Love',
        targetType: 'post',
        targetId: 'p1',
      })
      tools.iconFor.mockReturnValue('reaction:LOVE')
      tools.isWrite.mockReturnValue(true)
      repo.createAction.mockResolvedValue({ id: 'a1' })
      const toolset = await toolsetFromAMessage()

      const outcome = await toolset.run('react_to_post', { postId: 'p1', type: 'LOVE' })

      expect(tools.iconFor).toHaveBeenCalledWith('react_to_post', { postId: 'p1', type: 'LOVE' })
      expect(outcome.action).toMatchObject({ confirmIcon: 'reaction:LOVE' })
    })

    describe('a second card for the same thing', () => {
      const proposal = {
        ok: true,
        tool: 'comment_on_post',
        args: { postId: 'p1', body: 'thank you so much' },
        summary: 'Comment “thank you so much” on Week 1',
        confirmLabel: 'Post comment',
        targetType: 'post',
        targetId: 'p1',
      }

      it('is not made while one is waiting; Noto is told to point at that one', async () => {
        tools.proposeWrite.mockResolvedValue(proposal)
        tools.editableFor.mockReturnValue([BODY_FIELD])
        repo.findPendingAction.mockResolvedValue({
          id: 'a1',
          summary: 'Comment “thanks” on Week 1',
        })
        const toolset = await toolsetFromAMessage()

        const outcome = await toolset.run('comment_on_post', {
          postId: 'p1',
          body: 'thank you so much',
        })

        expect(repo.findPendingAction).toHaveBeenCalledWith('c1', 'comment_on_post', 'p1')
        expect(repo.createAction).not.toHaveBeenCalled()
        // No new card on the page: the one that is waiting is already there.
        expect(outcome.action).toBeUndefined()
        expect(outcome.result).toEqual({
          status: 'already_waiting',
          actionId: 'a1',
          summary: 'Comment “thanks” on Week 1',
          note: expect.stringMatching(/edit the words on that card/),
        })
      })

      it('does not offer to edit a waiting card that has no words to edit', async () => {
        tools.proposeWrite.mockResolvedValue({
          ...proposal,
          tool: 'react_to_post',
          summary: 'React Love to Week 1',
          confirmLabel: 'React Love',
        })
        tools.editableFor.mockReturnValue([])
        tools.isWrite.mockReturnValue(true)
        repo.findPendingAction.mockResolvedValue({ id: 'a1', summary: 'React Fire to Week 1' })
        const toolset = await toolsetFromAMessage()

        const outcome = await toolset.run('react_to_post', { postId: 'p1', type: 'LOVE' })

        const note = (outcome.result as { note: string }).note
        expect(note).toMatch(/answer that card/)
        expect(note).toMatch(/Not now/)
        // A reaction has no words to change, so editing is not on offer.
        expect(note).not.toMatch(/edit/)
      })

      it('is made when nothing is waiting, including after the first was answered', async () => {
        tools.proposeWrite.mockResolvedValue(proposal)
        repo.findPendingAction.mockResolvedValue(null)
        repo.createAction.mockResolvedValue({ id: 'a2' })
        const toolset = await toolsetFromAMessage()

        const outcome = await toolset.run('comment_on_post', {
          postId: 'p1',
          body: 'thank you so much',
        })

        expect(repo.createAction).toHaveBeenCalledTimes(1)
        expect(outcome.action).toMatchObject({ id: 'a2' })
      })

      it('looks for a waiting card on the target the write resolved to, not the words it was given', async () => {
        // A request names its course by code; the card is about the course it resolved to.
        tools.proposeWrite.mockResolvedValue({
          ...proposal,
          tool: 'create_request',
          targetType: 'course',
          targetId: 'c209',
        })
        repo.createAction.mockResolvedValue({ id: 'a3' })
        tools.isWrite.mockReturnValue(true)
        const toolset = await toolsetFromAMessage()

        await toolset.run('create_request', { courseCode: 'csc209', title: 'Notes' })

        expect(repo.findPendingAction).toHaveBeenCalledWith('c1', 'create_request', 'c209')
      })
    })

    it('saves nothing when the write cannot be proposed', async () => {
      tools.proposeWrite.mockResolvedValue({ ok: false, error: 'Not found' })
      const toolset = await toolsetFromAMessage()

      const outcome = await toolset.run('comment_on_post', { postId: 'p9', body: 'x' })

      expect(repo.createAction).not.toHaveBeenCalled()
      expect(outcome).toEqual({ result: { error: 'Not found' }, sources: [] })
    })

    // Like a read that fails: Gemini hears it didn't work and tells the student, instead of the
    // whole reply ending in "Something went wrong".
    it.each([
      ['checking it fails', () => tools.proposeWrite.mockRejectedValue(new Error('db down'))],
      [
        'saving the card fails',
        () => {
          tools.proposeWrite.mockResolvedValue({
            ok: true,
            tool: 'comment_on_post',
            args: { postId: 'p1', body: 'Thanks!' },
            summary: 'Comment',
            targetType: 'post',
            targetId: 'p1',
          })
          repo.createAction.mockRejectedValue(new Error('db down'))
        },
      ],
    ])('answers Gemini with an error when %s, and shows no card', async (_name, arrange) => {
      arrange()
      const toolset = await toolsetFromAMessage()

      const outcome = await toolset.run('comment_on_post', { postId: 'p1', body: 'Thanks!' })

      expect(outcome).toEqual({
        result: { error: 'That did not work. Try again later.' },
        sources: [],
      })
    })

    it('tells Gemini that writes wait for the student and must not be called done', async () => {
      await collect(service.sendMessage('c1', STUDENT, 'hi'))
      const prompt: string = agent.stream.mock.calls[0][1]
      expect(prompt).toMatch(/confirm/i)
      expect(prompt).toMatch(/never say .*done/i)
    })

    it('lists actions with their button and, while waiting, the fields the card may change', async () => {
      repo.listActions.mockResolvedValue([
        {
          id: 'a1',
          tool: 'comment_on_post',
          args: { postId: 'p1', body: 'Thanks!' },
          summary: 'Comment',
          confirmLabel: 'Post comment',
          status: 'PENDING',
          result: null,
          createdAt: QUESTION_AT,
          decidedAt: null,
        },
        {
          id: 'a0',
          tool: 'save_post',
          args: { postId: 'p1' },
          summary: 'Save',
          confirmLabel: null,
          status: 'CONFIRMED',
          result: {},
          createdAt: QUESTION_AT,
          decidedAt: QUESTION_AT,
        },
      ])
      tools.editableFor.mockReturnValue([BODY_FIELD])

      const actions = await service.listActions('c1', STUDENT)

      expect(actions[0]).toMatchObject({ confirmLabel: 'Post comment', editable: [BODY_FIELD] })
      // A tool with no icon says null, so the field is always there for a client to read.
      expect(actions[0].confirmIcon).toBeNull()
      // Saved before buttons had their own words; decided, so nothing to edit.
      expect(actions[1]).toMatchObject({ confirmLabel: 'Do it', editable: [] })
      // The saved arguments stay on the server.
      expect(actions[0]).not.toHaveProperty('args')
    })

    describe('confirmAction', () => {
      it('answers 404 for an action the student does not own', async () => {
        repo.findAction.mockResolvedValue(null)
        await expect(service.confirmAction('a1', STUDENT)).rejects.toThrow(NotFoundException)
        expect(repo.findAction).toHaveBeenCalledWith('a1', 'u1')
        expect(tools.runConfirmed).not.toHaveBeenCalled()
      })

      it('answers 409 when the action was already decided, and runs nothing', async () => {
        repo.findAction.mockResolvedValue(ACTION)
        repo.claimAction.mockResolvedValue(false)
        await expect(service.confirmAction('a1', STUDENT)).rejects.toThrow(ConflictException)
        expect(tools.runConfirmed).not.toHaveBeenCalled()
      })

      it('runs exactly the saved arguments once, stores the result and writes the audit log', async () => {
        repo.findAction.mockResolvedValue(ACTION)
        repo.claimAction.mockResolvedValue(true)
        tools.runConfirmed.mockResolvedValue({ id: 'comment1' })

        await expect(service.confirmAction('a1', STUDENT)).resolves.toEqual({
          id: 'a1',
          status: 'CONFIRMED',
          result: { id: 'comment1' },
        })

        // Marked as running, not done, until the write has finished.
        expect(repo.claimAction).toHaveBeenCalledWith('a1', 'RUNNING', undefined)
        expect(tools.runConfirmed).toHaveBeenCalledTimes(1)
        expect(tools.runConfirmed).toHaveBeenCalledWith(CTX, 'comment_on_post', {
          postId: 'p1',
          body: 'Thanks!',
        })
        expect(repo.finishAction).toHaveBeenCalledWith('a1', 'CONFIRMED', { id: 'comment1' })
        expect(audit.record).toHaveBeenCalledWith({
          action: 'assistant.comment_on_post',
          actorId: 'u1',
          targetType: 'post',
          targetId: 'p1',
          metadata: { via: 'assistant', actionId: 'a1', args: { postId: 'p1', body: 'Thanks!' } },
        })
      })

      describe('with edits from the card', () => {
        const EDITED_ARGS = { postId: 'p1', body: 'Thanks a lot!' }

        beforeEach(() => {
          repo.findAction.mockResolvedValue(ACTION)
          repo.claimAction.mockResolvedValue(true)
          tools.withEdits.mockReturnValue(EDITED_ARGS)
          tools.proposeWrite.mockResolvedValue({
            ok: true,
            tool: 'comment_on_post',
            args: EDITED_ARGS,
            summary: 'Comment “Thanks a lot!” on Week 1',
            confirmLabel: 'Post comment',
            targetType: 'post',
            targetId: 'p1',
          })
          tools.runConfirmed.mockResolvedValue({ id: 'comment1' })
        })

        it('checks the edited words like a new proposal, saves them with the claim and runs them', async () => {
          await expect(
            service.confirmAction('a1', STUDENT, { body: 'Thanks a lot!' }),
          ).resolves.toMatchObject({ status: 'CONFIRMED' })

          expect(tools.withEdits).toHaveBeenCalledWith('comment_on_post', ACTION.args, {
            body: 'Thanks a lot!',
          })
          expect(tools.proposeWrite).toHaveBeenCalledWith(CTX, 'comment_on_post', EDITED_ARGS)
          // One statement claims it and stores what will run, so the card and the run agree.
          expect(repo.claimAction).toHaveBeenCalledWith('a1', 'RUNNING', {
            args: EDITED_ARGS,
            summary: 'Comment “Thanks a lot!” on Week 1',
          })
          expect(tools.runConfirmed).toHaveBeenCalledWith(CTX, 'comment_on_post', EDITED_ARGS)
          expect(audit.record).toHaveBeenCalledWith(
            expect.objectContaining({
              metadata: {
                via: 'assistant',
                actionId: 'a1',
                args: EDITED_ARGS,
                editedOnCard: true,
              },
            }),
          )
        })

        it('refuses to run an edit that now resolves to a different target, and claims nothing', async () => {
          // e.g. a course code that was reassigned while the card waited
          tools.proposeWrite.mockResolvedValue({
            ok: true,
            tool: 'comment_on_post',
            args: { ...EDITED_ARGS, postId: 'p-other' },
            summary: 'Comment on another post',
            confirmLabel: 'Post comment',
            targetType: 'post',
            targetId: 'p-other',
          })

          await expect(
            service.confirmAction('a1', STUDENT, { body: 'Thanks a lot!' }),
          ).rejects.toThrow(ConflictException)
          expect(repo.claimAction).not.toHaveBeenCalled()
          expect(tools.runConfirmed).not.toHaveBeenCalled()
        })

        it('answers 400 and claims nothing when the edited words do not pass', async () => {
          tools.proposeWrite.mockResolvedValue({ ok: false, error: 'Invalid input: body' })

          await expect(service.confirmAction('a1', STUDENT, { body: '' })).rejects.toThrow(
            BadRequestException,
          )
          expect(repo.claimAction).not.toHaveBeenCalled()
          expect(tools.runConfirmed).not.toHaveBeenCalled()
        })

        it('passes on a refused field, such as the post an action targets, before claiming', async () => {
          tools.withEdits.mockImplementation(() => {
            throw new BadRequestException("postId can't be changed on this card")
          })

          await expect(service.confirmAction('a1', STUDENT, { postId: 'p9' })).rejects.toThrow(
            BadRequestException,
          )
          expect(repo.claimAction).not.toHaveBeenCalled()
        })

        it('treats an empty edits object as no edits', async () => {
          await service.confirmAction('a1', STUDENT, {})
          expect(tools.withEdits).not.toHaveBeenCalled()
          expect(repo.claimAction).toHaveBeenCalledWith('a1', 'RUNNING', undefined)
        })
      })

      it('marks the action FAILED with the error when the service refuses it', async () => {
        repo.findAction.mockResolvedValue(ACTION)
        repo.claimAction.mockResolvedValue(true)
        tools.runConfirmed.mockRejectedValue(new NotFoundException('Post not found'))

        await expect(service.confirmAction('a1', STUDENT)).resolves.toEqual({
          id: 'a1',
          status: 'FAILED',
          error: 'Post not found',
        })
        expect(repo.finishAction).toHaveBeenCalledWith('a1', 'FAILED', { error: 'Post not found' })
        expect(audit.record).not.toHaveBeenCalled()
      })

      it('does not show internal error text when an unexpected error stops the action', async () => {
        repo.findAction.mockResolvedValue(ACTION)
        repo.claimAction.mockResolvedValue(true)
        tools.runConfirmed.mockRejectedValue(
          new Error('Invalid `prisma.comment.create()` invocation: foreign key failed'),
        )

        const outcome = await service.confirmAction('a1', STUDENT)

        expect(outcome).toMatchObject({ status: 'FAILED' })
        expect(outcome).not.toMatchObject({ error: expect.stringContaining('prisma') })
        // It may have been saved before the error (a comment, then its mention lookup failing),
        // so it must not tell the student nothing changed.
        expect((outcome as { error: string }).error).not.toMatch(/nothing changed/i)
        expect((outcome as { error: string }).error).toMatch(/check/i)
        // Stored as uncertain, so later turns don't tell Gemini it failed.
        expect(repo.finishAction).toHaveBeenCalledWith('a1', 'FAILED', {
          error: (outcome as { error: string }).error,
          uncertain: true,
        })
      })

      it('still reports a done action as done when saving its result fails', async () => {
        repo.findAction.mockResolvedValue(ACTION)
        repo.claimAction.mockResolvedValue(true)
        tools.runConfirmed.mockResolvedValue({ id: 'comment-1' })
        repo.finishAction.mockRejectedValueOnce(new Error('db down'))

        await expect(service.confirmAction('a1', STUDENT)).resolves.toMatchObject({
          id: 'a1',
          status: 'CONFIRMED',
        })
        expect(repo.finishAction).not.toHaveBeenCalledWith('a1', 'FAILED', expect.anything())
        // The audit log does not depend on saving the result.
        expect(audit.record).toHaveBeenCalledWith(
          expect.objectContaining({ action: 'assistant.comment_on_post' }),
        )
      })

      it('saves the result of a done action on a later try', async () => {
        repo.findAction.mockResolvedValue(ACTION)
        repo.claimAction.mockResolvedValue(true)
        tools.runConfirmed.mockResolvedValue({ id: 'comment-1' })
        repo.finishAction.mockRejectedValueOnce(new Error('db blip'))

        await service.confirmAction('a1', STUDENT)

        expect(repo.finishAction).toHaveBeenCalledTimes(2)
        expect(repo.finishAction).toHaveBeenLastCalledWith('a1', 'CONFIRMED', { id: 'comment-1' })
        expect(tools.runConfirmed).toHaveBeenCalledTimes(1)
      })

      it('logs what a done action made when its result can’t be saved, so it can be fixed by hand', async () => {
        repo.findAction.mockResolvedValue(ACTION)
        repo.claimAction.mockResolvedValue(true)
        tools.runConfirmed.mockResolvedValue({ id: 'comment-1' })
        repo.finishAction.mockRejectedValue(new Error('db down'))
        const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)

        await service.confirmAction('a1', STUDENT)

        expect(tools.runConfirmed).toHaveBeenCalledTimes(1)
        expect(logged.mock.calls.map((c) => String(c[0])).join('\n')).toMatch(/a1.*comment-1/)
        logged.mockRestore()
      })

      it('is not marked done while the write is still running', async () => {
        repo.findAction.mockResolvedValue(ACTION)
        repo.claimAction.mockResolvedValue(true)
        tools.runConfirmed.mockImplementation(async () => {
          expect(repo.finishAction).not.toHaveBeenCalled()
          expect(repo.claimAction).not.toHaveBeenCalledWith('a1', 'CONFIRMED')
          return { id: 'comment1' }
        })

        await service.confirmAction('a1', STUDENT)

        expect(repo.finishAction).toHaveBeenCalledWith('a1', 'CONFIRMED', { id: 'comment1' })
      })

      it('answers 403 for a guest', async () => {
        await expect(service.confirmAction('a1', GUEST)).rejects.toThrow(ForbiddenException)
      })
    })

    describe('cancelAction', () => {
      it('marks a pending action cancelled and runs nothing', async () => {
        repo.findAction.mockResolvedValue(ACTION)
        repo.claimAction.mockResolvedValue(true)

        await expect(service.cancelAction('a1', STUDENT)).resolves.toEqual({
          id: 'a1',
          status: 'CANCELLED',
        })
        expect(repo.claimAction).toHaveBeenCalledWith('a1', 'CANCELLED')
        expect(tools.runConfirmed).not.toHaveBeenCalled()
      })

      it('answers 409 for an action already decided, and 404 for someone else’s', async () => {
        repo.findAction.mockResolvedValue(ACTION)
        repo.claimAction.mockResolvedValue(false)
        await expect(service.cancelAction('a1', STUDENT)).rejects.toThrow(ConflictException)

        repo.findAction.mockResolvedValue(null)
        await expect(service.cancelAction('a1', STUDENT)).rejects.toThrow(NotFoundException)
      })
    })

    it('tells Gemini in the next turn what the student decided', async () => {
      repo.recentMessages.mockResolvedValue([
        {
          role: 'USER',
          content: 'comment thanks',
          parts: null,
          createdAt: new Date('2026-11-11T09:59:00Z'),
        },
        {
          role: 'MODEL',
          content: 'Waiting for you.',
          parts: null,
          createdAt: new Date('2026-11-11T10:00:00Z'),
        },
        {
          role: 'USER',
          content: 'did it work?',
          parts: null,
          createdAt: new Date('2026-11-11T10:05:00Z'),
        },
      ])
      repo.decidedActionsSince.mockResolvedValue([
        { summary: 'Comment "Thanks!" on Week 1', status: 'CONFIRMED', result: { id: 'c1' } },
        { summary: 'Save Week 2', status: 'CANCELLED', result: null },
        { summary: 'React LIKE to Week 3', status: 'RUNNING', result: null },
      ])

      await collect(service.sendMessage('c1', STUDENT, 'did it work?'))

      // From the question that reply answered: a card can be decided while the reply streams.
      expect(repo.decidedActionsSince).toHaveBeenCalledWith('c1', new Date('2026-11-11T09:59:00Z'))
      const history = agent.stream.mock.calls[0][0]
      const lastTurn = history.at(-1)
      expect(lastTurn.role).toBe('user')
      expect(lastTurn.parts[0]).toEqual({ text: 'did it work?' })
      const note: string = lastTurn.parts[1].text
      expect(note).toContain('Comment "Thanks!" on Week 1: confirmed by the student and done')
      expect(note).toContain('Save Week 2: cancelled by the student')
      // Running, or stopped midway: Unishare can't tell which, so Gemini must not say either way.
      expect(note).toContain('React LIKE to Week 3: confirmed by the student')
      expect(note).toMatch(/React LIKE to Week 3: [^\n]*not known/)
    })

    it('keeps telling Gemini about an action whose outcome is unknown, on every later turn', async () => {
      repo.recentMessages.mockResolvedValue([
        {
          id: 'q1',
          role: 'USER',
          content: 'comment thanks',
          createdAt: new Date('2026-11-11T09:59:00Z'),
        },
        {
          id: 'r1',
          role: 'MODEL',
          content: 'Waiting for you.',
          createdAt: new Date('2026-11-11T10:00:00Z'),
        },
        {
          id: 'q2',
          role: 'USER',
          content: 'did it work?',
          createdAt: new Date('2026-11-11T10:05:00Z'),
        },
        {
          id: 'r2',
          role: 'MODEL',
          content: 'Not known yet.',
          createdAt: new Date('2026-11-11T10:06:00Z'),
        },
        {
          id: 'q3',
          role: 'USER',
          content: 'and now?',
          createdAt: new Date('2026-11-11T10:30:00Z'),
        },
      ])
      // Decided before the last reply, so the time window no longer finds it.
      repo.decidedActionsSince.mockResolvedValue([])
      repo.unfinishedActions.mockResolvedValue([
        { id: 'a1', summary: 'Comment "Thanks!" on Week 1', status: 'RUNNING', result: null },
      ])

      await collect(service.sendMessage('c1', STUDENT, 'and now?'))

      expect(repo.unfinishedActions).toHaveBeenCalledWith('c1')
      const note: string = agent.stream.mock.calls[0][0].at(-1).parts[1].text
      expect(note).toMatch(/Comment "Thanks!" on Week 1: [^\n]*not known/)
    })

    it('tells Gemini a card is still waiting for the student, so it never says it is done', async () => {
      repo.recentMessages.mockResolvedValue([
        {
          id: 'q1',
          role: 'USER',
          content: 'comment thanks',
          createdAt: new Date('2026-11-11T09:59:00Z'),
        },
        {
          id: 'r1',
          role: 'MODEL',
          content: 'Confirm it on the card.',
          createdAt: new Date('2026-11-11T10:00:00Z'),
        },
        {
          id: 'q2',
          role: 'USER',
          content: 'what are my saved posts?',
          createdAt: new Date('2026-11-11T10:05:00Z'),
        },
      ])
      repo.unfinishedActions.mockResolvedValue([
        { id: 'a1', summary: 'Comment "Thanks!" on Week 1', status: 'PENDING', result: null },
      ])

      await collect(service.sendMessage('c1', STUDENT, 'what are my saved posts?'))

      const note: string = agent.stream.mock.calls[0][0].at(-1).parts[1].text
      expect(note).toMatch(/Comment "Thanks!" on Week 1: [^\n]*waiting for the student/)
      expect(note).toMatch(/Comment "Thanks!" on Week 1: [^\n]*not done/i)
    })

    it('tells Gemini not to claim either outcome for an action that may have gone through', async () => {
      repo.recentMessages.mockResolvedValue([
        { id: 'q1', role: 'USER', content: 'react', createdAt: new Date('2026-11-11T09:59:00Z') },
        {
          id: 'r1',
          role: 'MODEL',
          content: 'Waiting.',
          createdAt: new Date('2026-11-11T10:00:00Z'),
        },
        { id: 'q2', role: 'USER', content: 'ok?', createdAt: new Date('2026-11-11T10:05:00Z') },
      ])
      repo.decidedActionsSince.mockResolvedValue([
        {
          id: 'a1',
          summary: 'React LIKE to Week 1',
          status: 'FAILED',
          result: { error: 'Something went wrong, and it may have gone through.', uncertain: true },
        },
        { id: 'a2', summary: 'Save Week 2', status: 'FAILED', result: { error: 'Post not found' } },
      ])

      await collect(service.sendMessage('c1', STUDENT, 'ok?'))

      const note: string = agent.stream.mock.calls[0][0].at(-1).parts[1].text
      expect(note).toMatch(/React LIKE to Week 1: [^\n]*not known/)
      expect(note).not.toMatch(/React LIKE to Week 1: confirmed, but it failed/)
      expect(note).toMatch(/Save Week 2: [^\n]*failed \(Post not found\)/)
    })

    it('reports an unknown action once when both lookups find it', async () => {
      repo.recentMessages.mockResolvedValue([
        { id: 'q1', role: 'USER', content: 'comment', createdAt: new Date('2026-11-11T09:59:00Z') },
        {
          id: 'r1',
          role: 'MODEL',
          content: 'Waiting.',
          createdAt: new Date('2026-11-11T10:00:00Z'),
        },
        { id: 'q2', role: 'USER', content: 'ok?', createdAt: new Date('2026-11-11T10:05:00Z') },
      ])
      const running = { id: 'a1', summary: 'Save Week 1', status: 'RUNNING', result: null }
      repo.decidedActionsSince.mockResolvedValue([running])
      repo.unfinishedActions.mockResolvedValue([running])

      await collect(service.sendMessage('c1', STUDENT, 'ok?'))

      const note: string = agent.stream.mock.calls[0][0].at(-1).parts[1].text
      expect(note.match(/Save Week 1/g)).toHaveLength(1)
    })

    it('lists a conversation’s actions for its owner only', async () => {
      repo.findConversation.mockResolvedValue(null)
      await expect(service.listActions('c1', STUDENT)).rejects.toThrow(NotFoundException)

      repo.findConversation.mockResolvedValue(CONVERSATION)
      await service.listActions('c1', STUDENT)
      expect(repo.listActions).toHaveBeenCalledWith('c1')
    })
  })
})
