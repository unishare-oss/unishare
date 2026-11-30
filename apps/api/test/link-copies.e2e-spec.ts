import { randomUUID } from 'node:crypto'
import { ConfigService } from '@nestjs/config'
import { Test, type TestingModule } from '@nestjs/testing'
import { LinkCopyReason, LinkCopyStatus, PostType } from '@/generated/prisma/enums'
import { LinkCopiesRepository } from '@/modules/link-copies/link-copies.repository'
import { LinkCopiesService } from '@/modules/link-copies/link-copies.service'
import { LINK_COPY_QUEUE } from '@/modules/link-copies/link-copies.constants'
import { LinkCopyBucketUsageService } from '@/modules/link-copies/link-copy-bucket-usage.service'
import { FileReleaseService } from '@/modules/files/file-release.service'
import { PrismaModule } from '@/prisma/prisma.module'
import { PrismaService } from '@/prisma/prisma.service'

jest.mock('@nestjs/bullmq', () => ({
  InjectQueue: (name: string) => jest.requireActual('@nestjs/common').Inject(name),
}))

// Run against a disposable, migrated PostgreSQL database with RUN_DB_TESTS=1.
const describeDb = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip

describeDb('Link copy admission (e2e)', () => {
  const fixtureId = `link-copy-e2e-${randomUUID()}`
  const [historyPost, firstPost, secondPost] = ['history', 'first', 'second'].map((suffix) => ({
    id: `${fixtureId}-${suffix}`,
    authorId: fixtureId,
    externalUrl: `https://files.example/${suffix}.pdf`,
  }))
  const queue = { getWaitingCount: jest.fn().mockResolvedValue(0), add: jest.fn() }
  let moduleFixture: TestingModule | undefined
  let prisma: PrismaService
  let service: LinkCopiesService
  let seeded = false

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL to a disposable test database')
    moduleFixture = await Test.createTestingModule({
      imports: [PrismaModule],
      providers: [
        LinkCopiesService,
        LinkCopiesRepository,
        { provide: ConfigService, useValue: new ConfigService() },
        { provide: LINK_COPY_QUEUE, useValue: queue },
        { provide: FileReleaseService, useValue: { releaseFile: jest.fn() } },
        {
          provide: LinkCopyBucketUsageService,
          useValue: { allowsCopy: async () => true },
        },
      ],
    }).compile()
    await moduleFixture.init()
    prisma = moduleFixture.get(PrismaService)
    service = moduleFixture.get(LinkCopiesService)

    await prisma.$transaction(async (tx) => {
      await tx.university.create({
        data: { id: fixtureId, name: fixtureId, shortName: 'Test', slug: fixtureId },
      })
      await tx.faculty.create({
        data: { id: fixtureId, name: 'Faculty', universityId: fixtureId },
      })
      await tx.department.create({
        data: { id: fixtureId, name: 'Department', facultyId: fixtureId },
      })
      await tx.course.create({
        data: { id: fixtureId, code: 'TEST', name: 'Test course', departmentId: fixtureId },
      })
      await tx.user.create({
        data: {
          id: fixtureId,
          name: 'Test student',
          email: `${fixtureId}@example.test`,
          departmentId: fixtureId,
          universityId: fixtureId,
        },
      })
      await tx.post.createMany({
        data: [historyPost, firstPost, secondPost].map((post) => ({
          ...post,
          shortCode: post.id,
          type: PostType.NOTE,
          courseId: fixtureId,
        })),
      })
      await tx.linkCopy.createMany({
        data: Array.from({ length: 19 }, (_, index) => ({
          postId: historyPost.id,
          requestedById: fixtureId,
          url: `https://files.example/history-${index}.pdf`,
          status: LinkCopyStatus.FAILED,
          reason: LinkCopyReason.daily_limit,
        })),
      })
    })
    seeded = true
  }, 15_000)

  afterAll(async () => {
    try {
      if (seeded) {
        await prisma.$transaction([
          prisma.post.deleteMany({ where: { authorId: fixtureId } }),
          prisma.user.deleteMany({ where: { id: fixtureId } }),
          prisma.course.deleteMany({ where: { id: fixtureId } }),
          prisma.department.deleteMany({ where: { id: fixtureId } }),
          prisma.faculty.deleteMany({ where: { id: fixtureId } }),
          prisma.university.deleteMany({ where: { id: fixtureId } }),
        ])
      }
    } finally {
      await moduleFixture?.close()
    }
  })

  it('queues exactly one of two parallel requests for the same student with one slot left', async () => {
    await Promise.all([service.requestFor(firstPost), service.requestFor(secondPost)])

    const rows = await prisma.linkCopy.findMany({
      where: { postId: { in: [firstPost.id, secondPost.id] } },
      select: { id: true, status: true, reason: true },
    })
    expect(rows).toHaveLength(2)
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ status: LinkCopyStatus.QUEUED, reason: null }),
        expect.objectContaining({
          status: LinkCopyStatus.FAILED,
          reason: LinkCopyReason.daily_limit,
        }),
      ]),
    )
    const queued = rows.find(({ status }) => status === LinkCopyStatus.QUEUED)
    expect(queue.add).toHaveBeenCalledTimes(1)
    expect(queue.add).toHaveBeenCalledWith(
      'copy',
      { linkCopyId: queued?.id },
      expect.objectContaining({ jobId: queued?.id }),
    )
  })
})
