import { ServiceUnavailableException } from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { PrismaService } from '@/prisma/prisma.service'
import { AiSummaryService, INTERACTIVE_LLM_TIMEOUT_MS } from './ai-summary.service'
import { FLASHCARD_LIMITS } from './flashcards'
import { TagsService } from '../tags/tags.service'
import { LlmService } from '../ai/llm/llm.service'
import { EmbeddingService } from '../ai/embedding/embedding.service'
import { RetrievalService } from '../ai/retrieval/retrieval.service'
import { DocumentExtractorService } from '../ai/extraction/document-extractor.service'

const CARDS = [
  { front: 'What is a stack?', back: 'Last in, first out' },
  { front: 'What is a queue?', back: 'First in, first out' },
]

describe('AiSummaryService.generateFlashcards', () => {
  let service: AiSummaryService
  let llmMock: { enabled: boolean; chat: jest.Mock }

  beforeEach(async () => {
    llmMock = { enabled: true, chat: jest.fn() }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiSummaryService,
        { provide: PrismaService, useValue: {} },
        { provide: TagsService, useValue: {} },
        { provide: LlmService, useValue: llmMock },
        { provide: EmbeddingService, useValue: {} },
        { provide: RetrievalService, useValue: {} },
        { provide: DocumentExtractorService, useValue: {} },
      ],
    }).compile()

    service = module.get(AiSummaryService)
    // A failed attempt is logged; the logs are not what these tests are about.
    jest.spyOn(service['logger'], 'warn').mockImplementation(() => undefined)
    jest.spyOn(service['logger'], 'error').mockImplementation(() => undefined)
  })

  it('throws ServiceUnavailableException when no AI provider is configured', async () => {
    llmMock.enabled = false
    await expect(service.generateFlashcards('text', 3)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    )
    expect(llmMock.chat).not.toHaveBeenCalled()
  })

  it('returns the cards the model wrote', async () => {
    llmMock.chat.mockResolvedValue(JSON.stringify(CARDS))

    await expect(service.generateFlashcards('material', 2)).resolves.toEqual(CARDS)
    expect(llmMock.chat).toHaveBeenCalledTimes(1)
  })

  it('puts the material and the card count in the prompt', async () => {
    llmMock.chat.mockResolvedValue(JSON.stringify(CARDS))

    await service.generateFlashcards('Stacks are LIFO.', 2)

    const messages = llmMock.chat.mock.calls[0][0] as { role: string; content: string }[]
    expect(messages[0].role).toBe('system')
    expect(messages[0].content).toContain('Stacks are LIFO.')
    expect(messages[0].content).toContain('exactly 2 flashcards')
  })

  // The Gemini proxy answers 400 to an empty user turn; see generateQuizQuestions.
  it('sends a user turn with words in it, never an empty one', async () => {
    llmMock.chat.mockResolvedValue(JSON.stringify(CARDS))

    await service.generateFlashcards('material', 2)

    const messages = llmMock.chat.mock.calls[0][0] as { role: string; content: string }[]
    const user = messages.filter((m) => m.role === 'user')
    expect(user).toHaveLength(1)
    expect(user[0].content.trim()).not.toBe('')
  })

  it('gives the model call a time limit, so a stalled proxy is cut off and retried', async () => {
    llmMock.chat.mockResolvedValue(JSON.stringify(CARDS))

    await service.generateFlashcards('material', 2)

    const options = llmMock.chat.mock.calls[0][1] as { timeoutMs?: number }
    expect(options.timeoutMs).toBe(INTERACTIVE_LLM_TIMEOUT_MS)
  })

  it('puts a summary in the prompt as written, even one full of replacement patterns', async () => {
    llmMock.chat.mockResolvedValue(JSON.stringify(CARDS))
    const summary = "Covers String.replace: $& is the match, $' the text after it, and $$ a dollar."

    await service.generateFlashcards(summary, 2)

    const system = (llmMock.chat.mock.calls[0][0] as { content: string }[])[0].content
    expect(system).toContain(summary)
    // Nothing was swapped in for the placeholder, and none of it is left behind.
    expect(system).not.toContain('{TEXT}')
  })

  it('asks again when the first reply has far fewer cards than were asked for', async () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ front: `Q${i}?`, back: 'A' }))
    llmMock.chat
      .mockResolvedValueOnce(JSON.stringify([six[0]]))
      .mockResolvedValueOnce(JSON.stringify(six))

    await expect(service.generateFlashcards('material', 6)).resolves.toEqual(six)
    expect(llmMock.chat).toHaveBeenCalledTimes(2)
  })

  it('only reads the first part of a long summary into the prompt', async () => {
    llmMock.chat.mockResolvedValue(JSON.stringify(CARDS))

    await service.generateFlashcards('a'.repeat(9000), 2)

    const system = (llmMock.chat.mock.calls[0][0] as { content: string }[])[0].content
    expect(system).toContain('a'.repeat(4000))
    expect(system).not.toContain('a'.repeat(4001))
  })

  it('asks again once when the first reply is not usable, and uses the second', async () => {
    llmMock.chat
      .mockResolvedValueOnce('[{"front": "Q?", "back": "a broken "quote" here"}]')
      .mockResolvedValueOnce(JSON.stringify(CARDS))

    await expect(service.generateFlashcards('material', 2)).resolves.toEqual(CARDS)
    expect(llmMock.chat).toHaveBeenCalledTimes(2)
  })

  it('fails after two bad replies rather than looping', async () => {
    llmMock.chat.mockResolvedValue('[]')

    await expect(service.generateFlashcards('material', 2)).rejects.toThrow(/no flashcards/)
    expect(llmMock.chat).toHaveBeenCalledTimes(2)
  })

  it('fails when the model returns nothing', async () => {
    llmMock.chat.mockResolvedValue(null)
    await expect(service.generateFlashcards('material', 2)).rejects.toThrow(
      'Failed to generate flashcards',
    )
  })

  it('does not try a second time when the provider says it is busy or off', async () => {
    llmMock.chat.mockRejectedValue(new ServiceUnavailableException('The AI service is busy.'))

    await expect(service.generateFlashcards('material', 2)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    )
    expect(llmMock.chat).toHaveBeenCalledTimes(1)
  })

  it.each([0, FLASHCARD_LIMITS.max + 1, 2.5, -1])('refuses a count of %s', async (count) => {
    await expect(service.generateFlashcards('material', count)).rejects.toThrow(/between/)
    expect(llmMock.chat).not.toHaveBeenCalled()
  })
})
