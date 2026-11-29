import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PostAiChat } from '@/components/post-detail/post-ai-chat'
import type { PostDetailEntity } from '@/src/lib/api/generated/unishareAPI.schemas'

const mocks = vi.hoisted(() => ({
  chatUnavailable: false,
  quizUnavailable: false,
  chatCheckedAt: 0,
  quizCheckedAt: 0,
}))

vi.mock('@/hooks/use-ai-index-status', () => ({
  useAiIndexStatus: () => ({
    status: { state: 'ready', indexedChunks: 40, supportedFiles: 1, readyFiles: 1 },
    isLoading: false,
  }),
}))
vi.mock('@/hooks/use-post-ai-chat', () => ({
  usePostAiChat: () => ({
    messages: [],
    sendMessage: vi.fn(),
    regenerate: vi.fn(),
    isPending: false,
    reset: vi.fn(),
    unavailable: mocks.chatUnavailable,
    aiCheckedAt: mocks.chatCheckedAt,
  }),
}))
vi.mock('@/hooks/use-practice-quiz', () => ({
  usePracticeQuiz: () => ({
    quiz: null,
    round: 0,
    isLoading: false,
    error: null,
    start: vi.fn(),
    unavailable: mocks.quizUnavailable,
    aiCheckedAt: mocks.quizCheckedAt,
  }),
}))
vi.mock('@/hooks/use-suggested-questions', () => ({ useSuggestedQuestions: () => [] }))

const post = {
  id: 'post-1',
  files: [{ id: 'f1', mimeType: 'application/pdf' }],
} as unknown as PostDetailEntity

async function renderOpened() {
  render(<PostAiChat post={post} />)
  await userEvent.click(screen.getByRole('button', { name: /ask ai/i }))
}

describe('PostAiChat when the AI is unavailable', () => {
  beforeEach(() => {
    mocks.chatUnavailable = false
    mocks.quizUnavailable = false
    mocks.chatCheckedAt = 0
    mocks.quizCheckedAt = 0
  })

  it.each([
    ['the chat', 'chatUnavailable'],
    ['the practice quiz', 'quizUnavailable'],
  ] as const)('says so when %s found it down', async (_where, flag) => {
    mocks[flag] = true
    if (flag === 'chatUnavailable') mocks.chatCheckedAt = 1
    else mocks.quizCheckedAt = 1
    await renderOpened()

    expect(screen.getByText(/The AI is busy or switched off right now/)).toBeInTheDocument()
  })

  it.each([
    ['the quiz failed, then a chat answer worked', 'quiz'],
    ['the chat failed, then a quiz worked', 'chat'],
  ] as const)('clears the notice when %s', async (_case, failed) => {
    if (failed === 'quiz') {
      Object.assign(mocks, { quizUnavailable: true, quizCheckedAt: 1, chatCheckedAt: 2 })
    } else {
      Object.assign(mocks, { chatUnavailable: true, chatCheckedAt: 1, quizCheckedAt: 2 })
    }
    await renderOpened()

    expect(screen.queryByText(/The AI is busy or switched off right now/)).toBeNull()
  })

  it('says nothing while the AI is working', async () => {
    await renderOpened()

    expect(screen.queryByText(/The AI is busy or switched off right now/)).toBeNull()
  })
})
