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
