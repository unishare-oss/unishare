import { Test } from '@nestjs/testing'
import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { AssistantService, DAILY_MESSAGE_LIMIT, type AssistantUser } from './assistant.service'
import { AssistantRepository } from './assistant.repository'
import { GeminiAgentService } from './gemini-agent.service'
import { AgentToolsService } from '@/modules/agent-tools/agent-tools.service'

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
  let tools: { geminiDeclarations: jest.Mock; runForAssistant: jest.Mock; labelFor: jest.Mock }

  beforeEach(async () => {
    repo = {
      listConversations: jest.fn().mockResolvedValue([]),
      createConversation: jest.fn(),
      findConversation: jest.fn(),
      renameConversation: jest.fn(),
      deleteConversation: jest.fn(),
      listMessages: jest.fn().mockResolvedValue([]),
      recentMessages: jest.fn().mockResolvedValue([]),
      countUserMessagesSince: jest.fn().mockResolvedValue(0),
      profile: jest.fn(),
      addMessage: jest
        .fn()
        .mockImplementation((_c, role) =>
          Promise.resolve({ id: role === 'USER' ? 'm-user' : 'm-model' }),
        ),
    }
    agent = { enabled: true, stream: jest.fn().mockImplementation(() => textStream('Hi')) }
    tools = {
      geminiDeclarations: jest.fn().mockReturnValue([{ name: 'search_posts' }]),
      runForAssistant: jest.fn().mockResolvedValue({ result: { ok: true }, sources: [] }),
      labelFor: jest.fn().mockReturnValue('Searching posts…'),
    }

    const module = await Test.createTestingModule({
      providers: [
        AssistantService,
        { provide: AssistantRepository, useValue: repo },
        { provide: GeminiAgentService, useValue: agent },
        { provide: AgentToolsService, useValue: tools },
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
    ])('%s answers 404 for a conversation the student does not own', async (_name, call) => {
      repo.findConversation.mockResolvedValue(null)

      await expect(call(service)).rejects.toThrow(NotFoundException)
      expect(repo.findConversation).toHaveBeenCalledWith('c1', 'u1')
      expect(repo.renameConversation).not.toHaveBeenCalled()
      expect(repo.deleteConversation).not.toHaveBeenCalled()
    })

    it('renames and deletes the owner’s conversation', async () => {
      repo.findConversation.mockResolvedValue(CONVERSATION)

      await service.rename('c1', STUDENT, '  Exam prep  ')
      await service.remove('c1', STUDENT)

      expect(repo.renameConversation).toHaveBeenCalledWith('c1', 'Exam prep')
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
      repo.countUserMessagesSince.mockResolvedValue(12)

      await expect(service.status(STUDENT)).resolves.toEqual({
        enabled: true,
        remainingToday: DAILY_MESSAGE_LIMIT - 12,
      })
      const since: Date = repo.countUserMessagesSince.mock.calls[0][1]
      expect(since.getUTCHours()).toBe(0)
      expect(since.getUTCMinutes()).toBe(0)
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
      repo.countUserMessagesSince.mockResolvedValue(50)

      const promise = collect(service.sendMessage('c1', STUDENT, 'hi'))

      await expect(promise).rejects.toThrow(HttpException)
      await promise.catch((err: HttpException) => {
        expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS)
        expect(err.message).toMatch(/limit/i)
        expect(err.message).toMatch(/tomorrow/i)
      })
      expect(repo.addMessage).not.toHaveBeenCalled()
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

      expect(repo.recentMessages).toHaveBeenCalledWith('c1', 30)
      const [history, prompt] = agent.stream.mock.calls[0]
      expect(history).toEqual([
        { role: 'user', parts: [{ text: 'first' }] },
        { role: 'model', parts: [{ text: 'answer' }] },
        { role: 'user', parts: [{ text: 'Hello' }] },
      ])
      expect(prompt).toContain('Ploy')
      expect(prompt).toContain('KMUTT')
    })

    it('names a new conversation from its first message', async () => {
      await collect(service.sendMessage('c1', STUDENT, '  When is my discrete maths midterm?  '))
      expect(repo.renameConversation).toHaveBeenCalledWith(
        'c1',
        'When is my discrete maths midterm?',
      )
    })

    it('shortens a long first message to a title of at most 60 characters', async () => {
      const text =
        'Can you explain the difference between a linked list and an array with examples please'
      await collect(service.sendMessage('c1', STUDENT, text))

      const title: string = repo.renameConversation.mock.calls[0][1]
      expect(title.length).toBeLessThanOrEqual(60)
      expect(text.startsWith(title.replace(/…$/, ''))).toBe(true)
    })

    it('keeps a title the student already chose', async () => {
      repo.findConversation.mockResolvedValue({ ...CONVERSATION, title: 'Exam prep' })
      await collect(service.sendMessage('c1', STUDENT, 'hi'))
      expect(repo.renameConversation).not.toHaveBeenCalled()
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
})
