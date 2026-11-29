import { BadRequestException, NotFoundException } from '@nestjs/common'
import { SiteNoticeKind } from '@/generated/prisma/client'
import { NoticesService } from './notices.service'

describe('NoticesService', () => {
  const now = new Date('2026-12-01T10:00:00.000Z')
  let prisma: {
    siteNotice: {
      findMany: jest.Mock
      findUnique: jest.Mock
      create: jest.Mock
      update: jest.Mock
      deleteMany: jest.Mock
    }
  }
  let service: NoticesService

  beforeEach(() => {
    prisma = {
      siteNotice: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 'n1' }),
        update: jest.fn().mockResolvedValue({ id: 'n1' }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    }
    service = new NoticesService(prisma as never)
  })

  describe('findActive', () => {
    it('shows the notices for everybody and the reader’s own university, within their window', async () => {
      await service.findActive('u1', now)

      const { where, orderBy } = prisma.siteNotice.findMany.mock.calls[0][0]
      expect(where.startsAt).toEqual({ lte: now })
      expect(where.OR).toEqual([{ endsAt: null }, { endsAt: { gt: now } }])
      expect(where.AND).toEqual([{ OR: [{ universityId: null }, { universityId: 'u1' }] }])
      // Maintenance sorts first, so the urgent line is the one read first.
      expect(orderBy[0]).toEqual({ kind: 'asc' })
    })

    it.each([[null], [undefined]])(
      'shows only the notices for everybody to someone with university %s',
      async (universityId) => {
        await service.findActive(universityId, now)

        expect(prisma.siteNotice.findMany.mock.calls[0][0].where.AND).toEqual([
          { OR: [{ universityId: null }] },
        ])
      },
    )
  })

  describe('create', () => {
    it('saves a trimmed message and who made it', async () => {
      await service.create(
        { kind: SiteNoticeKind.ANNOUNCEMENT, message: '  Timetables are in.  ' },
        'admin1',
      )

      expect(prisma.siteNotice.create.mock.calls[0][0].data).toMatchObject({
        kind: 'ANNOUNCEMENT',
        message: 'Timetables are in.',
        createdBy: 'admin1',
      })
    })

    it('treats blank form fields as none, and drops a label that has no link', async () => {
      await service.create(
        {
          kind: SiteNoticeKind.MAINTENANCE,
          message: 'Down at 22:00',
          linkUrl: '  ',
          linkLabel: 'Status page',
          universityId: '',
        },
        'admin1',
      )

      expect(prisma.siteNotice.create.mock.calls[0][0].data).toMatchObject({
        linkUrl: null,
        linkLabel: null,
        universityId: null,
      })
    })

    it('refuses a notice that ends before it starts', async () => {
      await expect(
        service.create(
          {
            kind: SiteNoticeKind.MAINTENANCE,
            message: 'Backwards',
            startsAt: new Date('2026-12-02'),
            endsAt: new Date('2026-12-01'),
          },
          'admin1',
        ),
      ).rejects.toBeInstanceOf(BadRequestException)
      expect(prisma.siteNotice.create).not.toHaveBeenCalled()
    })
  })

  describe('update', () => {
    it('answers 404 for a notice that does not exist', async () => {
      prisma.siteNotice.findUnique.mockResolvedValue(null)

      await expect(service.update('nope', { message: 'x' })).rejects.toBeInstanceOf(
        NotFoundException,
      )
    })

    it('checks a new end against the notice’s existing start', async () => {
      prisma.siteNotice.findUnique.mockResolvedValue({
        startsAt: new Date('2026-12-05'),
        endsAt: null,
      })

      await expect(service.update('n1', { endsAt: new Date('2026-12-04') })).rejects.toBeInstanceOf(
        BadRequestException,
      )
    })

    it('ends a notice now by setting its end, and leaves other fields alone', async () => {
      prisma.siteNotice.findUnique.mockResolvedValue({
        startsAt: new Date('2026-11-01'),
        endsAt: null,
      })

      await service.update('n1', { endsAt: now })

      const data = prisma.siteNotice.update.mock.calls[0][0].data
      expect(data.endsAt).toEqual(now)
      expect(data).not.toHaveProperty('message')
      expect(data.linkUrl).toBeUndefined()
    })
  })

  describe('remove', () => {
    it('answers 404 when there was nothing to delete', async () => {
      prisma.siteNotice.deleteMany.mockResolvedValue({ count: 0 })

      await expect(service.remove('nope')).rejects.toBeInstanceOf(NotFoundException)
    })
  })
})
