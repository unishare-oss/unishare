import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { CreateSiteNoticeDto, UpdateSiteNoticeDto } from './dto/site-notice.dto'

const NOTICE_SELECT = {
  id: true,
  kind: true,
  message: true,
  linkUrl: true,
  linkLabel: true,
  universityId: true,
  startsAt: true,
  endsAt: true,
} as const

/** Maintenance first, then the newest: the most urgent line is the one read first. */
const DISPLAY_ORDER = [{ kind: 'asc' as const }, { startsAt: 'desc' as const }]

@Injectable()
export class NoticesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The notices someone should see now: the ones for everybody, plus their own university's.
   * Anyone without a university, signed out included, gets only the ones for everybody.
   */
  findActive(universityId: string | null | undefined, now = new Date()) {
    return this.prisma.siteNotice.findMany({
      where: {
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
        AND: [{ OR: [{ universityId: null }, ...(universityId ? [{ universityId }] : [])] }],
      },
      orderBy: DISPLAY_ORDER,
      select: NOTICE_SELECT,
      take: 5,
    })
  }

  findAll() {
    return this.prisma.siteNotice.findMany({
      orderBy: [{ startsAt: 'desc' }],
      select: NOTICE_SELECT,
      take: 100,
    })
  }

  async create(dto: CreateSiteNoticeDto, createdBy: string) {
    const data = this.normalise(dto)
    this.assertWindow(data.startsAt ?? new Date(), data.endsAt ?? null)
    return this.prisma.siteNotice.create({
      data: { ...data, kind: dto.kind, message: dto.message.trim(), createdBy },
      select: NOTICE_SELECT,
    })
  }

  async update(id: string, dto: UpdateSiteNoticeDto) {
    const existing = await this.prisma.siteNotice.findUnique({
      where: { id },
      select: { startsAt: true, endsAt: true },
    })
    if (!existing) throw new NotFoundException('Notice not found')

    const data = this.normalise(dto)
    this.assertWindow(
      data.startsAt ?? existing.startsAt,
      data.endsAt === undefined ? existing.endsAt : data.endsAt,
    )
    return this.prisma.siteNotice.update({
      where: { id },
      data: { ...data, ...(dto.message !== undefined && { message: dto.message.trim() }) },
      select: NOTICE_SELECT,
    })
  }

  async remove(id: string) {
    const { count } = await this.prisma.siteNotice.deleteMany({ where: { id } })
    if (count === 0) throw new NotFoundException('Notice not found')
  }

  /** Empty strings from a form mean "none", and a link label without a link means nothing. */
  private normalise(dto: UpdateSiteNoticeDto) {
    const blank = (value: string | null | undefined) =>
      value === undefined ? undefined : value?.trim() || null
    const linkUrl = blank(dto.linkUrl)
    return {
      ...(dto.kind !== undefined && { kind: dto.kind }),
      linkUrl,
      linkLabel: linkUrl === null ? null : blank(dto.linkLabel),
      universityId: blank(dto.universityId),
      startsAt: dto.startsAt,
      endsAt: dto.endsAt === undefined ? undefined : (dto.endsAt ?? null),
    }
  }

  private assertWindow(startsAt: Date, endsAt: Date | null) {
    if (endsAt && endsAt <= startsAt) {
      throw new BadRequestException('A notice has to end after it starts')
    }
  }
}
