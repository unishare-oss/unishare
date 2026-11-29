import { firstValueFrom } from 'rxjs'
import { NotificationsBus } from './notifications.bus'
import { NotificationsService } from './notifications.service'

const localBus = () => new NotificationsBus({ get: () => undefined } as any)

describe('NotificationsService mentions', () => {
  let repo: { create: jest.Mock; createMentions: jest.Mock }
  let service: NotificationsService

  beforeEach(() => {
    repo = {
      create: jest.fn().mockResolvedValue({ id: 'n1' }),
      createMentions: jest
        .fn()
        .mockImplementation((rows: { userId: string }[]) =>
          Promise.resolve(rows.map((row, i) => ({ id: `n${i}`, ...row }))),
        ),
    }
    service = new NotificationsService(repo as any, localBus())
  })

  it('saves one MENTION row per recipient and streams each to its recipient', async () => {
    const a = firstValueFrom(service.streamForUser('a'))
    const b = firstValueFrom(service.streamForUser('b'))
    const other = jest.fn()
    service.streamForUser('c').subscribe(other)

    await service.notifyMentions({
      postId: 'p1',
      commentId: 'c1',
      actorName: 'Jane',
      postTitle: 'Notes',
      recipientIds: ['a', 'b'],
    })

    const message = 'Jane mentioned you in a comment on "Notes".'
    expect(repo.createMentions).toHaveBeenCalledWith([
      { userId: 'a', type: 'MENTION', message, postId: 'p1', commentId: 'c1' },
      { userId: 'b', type: 'MENTION', message, postId: 'p1', commentId: 'c1' },
    ])
    expect(await a).toEqual({ data: expect.objectContaining({ userId: 'a', commentId: 'c1' }) })
    expect(await b).toEqual({ data: expect.objectContaining({ userId: 'b', commentId: 'c1' }) })
    expect(other).not.toHaveBeenCalled()
  })

  it('streams only the rows the repository returns, so an already-notified person gets none', async () => {
    repo.createMentions.mockResolvedValue([
      { id: 'n1', userId: 'b', type: 'MENTION', commentId: 'c1' },
    ])
    const a = jest.fn()
    const b = firstValueFrom(service.streamForUser('b'))
    service.streamForUser('a').subscribe(a)

    await service.notifyMentions({
      postId: 'p1',
      commentId: 'c1',
      actorName: 'Jane',
      recipientIds: ['a', 'b'],
    })

    expect(await b).toEqual({ data: expect.objectContaining({ userId: 'b' }) })
    expect(a).not.toHaveBeenCalled()
  })

  it('saves nothing when nobody is mentioned', async () => {
    await service.notifyMentions({
      postId: 'p1',
      commentId: 'c1',
      actorName: 'Jane',
      recipientIds: [],
    })
    expect(repo.createMentions).not.toHaveBeenCalled()
  })

  it('notifyComment skips the post author when they are in exceptUserIds', async () => {
    await service.notifyComment('p1', 'author', 'u1', 'Notes', 'Jane', ['author'])
    expect(repo.create).not.toHaveBeenCalled()
  })

  it('notifyComment still notifies the post author when not excluded', async () => {
    await service.notifyComment('p1', 'author', 'u1', 'Notes', 'Jane', ['other'])
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'author', type: 'COMMENT_ADDED' }),
    )
  })
})

describe('NotificationsService exam reminders', () => {
  it('formats the exam date in Bangkok time', async () => {
    const repo = { create: jest.fn().mockResolvedValue({ id: 'n1' }) }
    const service = new NotificationsService(repo as any, localBus())
    await service.notifyExamReminder('e1', 'CS101', 'Final', new Date('2026-11-24T23:00:00.000Z'), [
      'u1',
    ])

    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'CS101 Final is coming up on Nov 25.' }),
    )
  })

  it('gives the closer reminder the day and time in Bangkok time', async () => {
    const repo = { create: jest.fn().mockResolvedValue({ id: 'n1' }) }
    const service = new NotificationsService(repo as any, localBus())
    await service.notifyExamFinalReminder(
      'e1',
      'CS101',
      'Final',
      new Date('2026-11-24T23:00:00.000Z'),
      ['u1', 'u2'],
    )

    expect(repo.create).toHaveBeenCalledTimes(2)
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        type: 'EXAM_REMINDER',
        examId: 'e1',
        message: 'CS101 Final is on Wed, Nov 25 at 6:00 AM. Good luck!',
      }),
    )
  })

  it('sends no closer reminder when no one is taking the course', async () => {
    const repo = { create: jest.fn() }
    const service = new NotificationsService(repo as any, localBus())

    await service.notifyExamFinalReminder('e1', 'CS101', 'Final', new Date(), [])

    expect(repo.create).not.toHaveBeenCalled()
  })
})
