import { AssistantRepository } from './assistant.repository'

describe('AssistantRepository.withdrawQuestion', () => {
  const day = new Date('2026-12-01T00:00:00Z')
  let tx: {
    assistantMessage: { deleteMany: jest.Mock }
    assistantUsage: { updateMany: jest.Mock }
  }
  let prisma: { $transaction: jest.Mock }
  let repository: AssistantRepository

  beforeEach(() => {
    tx = {
      assistantMessage: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
      assistantUsage: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    }
    prisma = { $transaction: jest.fn((run: (t: typeof tx) => unknown) => run(tx)) }
    repository = new AssistantRepository(prisma as any)
  })

  it('deletes the question and gives the day’s message back in one transaction', async () => {
    await repository.withdrawQuestion('m1', 'u1', day)

    expect(prisma.$transaction).toHaveBeenCalledTimes(1)
    expect(tx.assistantMessage.deleteMany).toHaveBeenCalledWith({ where: { id: 'm1' } })
    expect(tx.assistantUsage.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', day, count: { gt: 0 } },
      data: { count: { decrement: 1 } },
    })
  })

  // A retry after a commit whose answer was lost finds the question gone and must not refund twice.
  it('gives nothing back when the question was already deleted', async () => {
    tx.assistantMessage.deleteMany.mockResolvedValue({ count: 0 })

    await repository.withdrawQuestion('m1', 'u1', day)

    expect(tx.assistantUsage.updateMany).not.toHaveBeenCalled()
  })
})

describe('AssistantRepository.findPendingAction', () => {
  it('looks for a card of this kind on this target that is still waiting, newest first', async () => {
    const findFirst = jest.fn().mockResolvedValue({ id: 'a1', summary: 'Save Week 1' })
    const repository = new AssistantRepository({ assistantAction: { findFirst } } as any)

    await expect(repository.findPendingAction('c1', 'save_post', 'p1')).resolves.toEqual({
      id: 'a1',
      summary: 'Save Week 1',
    })

    // Waiting only: one the student already answered must not block the next ask.
    expect(findFirst).toHaveBeenCalledWith({
      where: { conversationId: 'c1', tool: 'save_post', targetId: 'p1', status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, summary: true },
    })
  })
})

describe('AssistantRepository.deleteSurface', () => {
  it('removes the surface, and is no error when it is already gone', async () => {
    const deleteMany = jest.fn().mockResolvedValue({ count: 0 })
    const repository = new AssistantRepository({ assistantSurface: { deleteMany } } as any)

    await expect(repository.deleteSurface('s1')).resolves.toEqual({ count: 0 })

    expect(deleteMany).toHaveBeenCalledWith({ where: { id: 's1' } })
  })
})

describe('AssistantRepository.unfinishedActions', () => {
  // Gemini hears about these on every turn: a card still waiting, or one confirmed whose outcome
  // is unknown. Without them it guesses, and once said a waiting comment had been posted.
  it('finds cards still waiting for the student and actions whose outcome is unknown', async () => {
    const prisma = { assistantAction: { findMany: jest.fn().mockResolvedValue([]) } }
    const repository = new AssistantRepository(prisma as any)

    await repository.unfinishedActions('c1')

    expect(prisma.assistantAction.findMany.mock.calls[0][0].where).toEqual({
      conversationId: 'c1',
      status: { in: ['PENDING', 'RUNNING'] },
    })
  })
})

describe('AssistantRepository.addMessage', () => {
  // Two saves can commit out of order; the later activity must win, so the chat never moves
  // down the list. One statement in the database, not a read then a write.
  it('moves the chat to the newer of its stored activity time and this message', async () => {
    const executeRaw = jest.fn().mockResolvedValue(1)
    const create = jest.fn().mockResolvedValue({ id: 'm1' })
    const prisma = {
      assistantMessage: { create },
      $executeRaw: executeRaw,
      $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    }
    const repository = new AssistantRepository(prisma as any)

    await expect(repository.addMessage('c1', 'USER', 'hi')).resolves.toEqual({ id: 'm1' })

    const sql = (executeRaw.mock.calls[0][0] as TemplateStringsArray).join('?')
    expect(sql).toMatch(/GREATEST\("updatedAt", \?\)/)
    expect(executeRaw.mock.calls[0]).toContain('c1')
  })
})
