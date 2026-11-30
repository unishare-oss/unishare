import { FeaturesService } from '@/config/features.service'
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { CoursesService } from '@/modules/courses/courses.service'
import { NotificationsService } from '@/modules/notifications/notifications.service'
import { MyCoursesService } from '@/modules/my-courses/my-courses.service'
import { UniversityScope } from '@/common/university-scope'
import { ExamsRepository } from './exams.repository'
import { CreateExamDto } from './dto/create-exam.dto'
import { UpdateExamDto } from './dto/update-exam.dto'
import type { ExamBulkSkipReason } from './exams.types'

/** How far ahead of an exam its first reminder notification fires. */
export const EXAM_REMINDER_LEAD_DAYS = 14
/**
 * The second, closer reminder goes out once the exam is this near. Two days, because the nightly
 * job runs once a day: any exam tomorrow, whatever its hour, is inside the window on the night before.
 */
export const EXAM_FINAL_REMINDER_LEAD_HOURS = 48

function examKey(courseId: string, startsAt: Date): string {
  return `${courseId}:${startsAt.toISOString()}`
}

type ExamForReminder = {
  id: string
  title: string
  startsAt: Date
  reminderSentAt: Date | null
  course: { id: string; code: string; departmentId: string; yearLevel: number | null }
}

interface ExamRangeFilter {
  departmentId?: string
  courseId?: string
  studentId?: string
}

@Injectable()
export class ExamsService {
  private readonly logger = new Logger(ExamsService.name)

  constructor(
    private readonly examsRepository: ExamsRepository,
    private readonly coursesService: CoursesService,
    private readonly notificationsService: NotificationsService,
    private readonly myCoursesService: MyCoursesService,
    private readonly features: FeaturesService,
  ) {}

  // Another university's course is a 404, so staff can't add exams to it.
  async create(dto: CreateExamDto, createdBy: string, scope: UniversityScope) {
    await this.coursesService.findOne(dto.courseId, scope)
    this.assertValidTimeRange(dto.startsAt, dto.endsAt)
    const exam = await this.examsRepository.create(dto, createdBy)
    await this.remindIfDue(exam, new Date())
    return exam
  }

  async bulkCreate(rows: CreateExamDto[], createdBy: string, scope: UniversityScope) {
    if (scope.kind === 'none') {
      throw new BadRequestException('A university scope is required to publish exams')
    }
    if (rows.length === 0) return { created: [], skipped: [] }

    const courseIds = [...new Set(rows.map(({ courseId }) => courseId))]
    const validCourseIds = new Set(await this.coursesService.findIdsInScope(courseIds, scope))
    const invalidCourseIndex = rows.findIndex(({ courseId }) => !validCourseIds.has(courseId))
    if (invalidCourseIndex >= 0) {
      throw new NotFoundException(`Course in row ${invalidCourseIndex + 1} was not found`)
    }
    rows.forEach((row, index) => {
      try {
        this.assertValidTimeRange(row.startsAt, row.endsAt)
      } catch {
        throw new BadRequestException(`Invalid time range in row ${index + 1}`)
      }
    })

    const existing = await this.examsRepository.findByCourseAndStart(
      rows.map(({ courseId, startsAt }) => ({ courseId, startsAt: new Date(startsAt) })),
    )
    const existingKeys = new Set(
      existing.map(({ courseId, startsAt }) => examKey(courseId, startsAt)),
    )
    const seenKeys = new Set<string>()
    const rowsToCreate: CreateExamDto[] = []
    const skipped: { index: number; reason: ExamBulkSkipReason }[] = []
    rows.forEach((row, index) => {
      const key = examKey(row.courseId, new Date(row.startsAt))
      if (seenKeys.has(key)) {
        skipped.push({ index, reason: 'duplicate_in_request' })
      } else if (existingKeys.has(key)) {
        skipped.push({ index, reason: 'existing' })
      } else {
        rowsToCreate.push(row)
      }
      seenKeys.add(key)
    })

    const created =
      rowsToCreate.length > 0 ? await this.examsRepository.bulkCreate(rowsToCreate, createdBy) : []
    await Promise.all(created.map((exam) => this.remindIfDue(exam, new Date())))
    return { created, skipped }
  }

  async findInRange(
    from: string,
    to: string,
    scope: UniversityScope,
    { departmentId, courseId, studentId }: ExamRangeFilter = {},
  ) {
    let courseIds = courseId ? [courseId] : undefined
    // With studentId, only exams for that student's final course list.
    if (studentId) {
      const { final } = await this.myCoursesService.getForStudent(studentId)
      const finalIds = final.map((course) => course.id)
      courseIds = courseId ? finalIds.filter((id) => id === courseId) : finalIds
      if (courseIds.length === 0) return []
    }
    return this.examsRepository.findInRange(
      new Date(from),
      new Date(to),
      scope,
      departmentId,
      courseIds,
    )
  }

  async findOne(id: string, scope: UniversityScope) {
    const exam = await this.examsRepository.findById(id, scope)
    if (!exam) throw new NotFoundException('Exam not found')
    return exam
  }

  async update(id: string, dto: UpdateExamDto, scope: UniversityScope) {
    const existing = await this.findOne(id, scope)
    if (dto.courseId !== undefined) {
      await this.coursesService.findOne(dto.courseId, scope)
    }

    const startsAt = dto.startsAt ?? existing.startsAt.toISOString()
    const endsAt = dto.endsAt !== undefined ? dto.endsAt : (existing.endsAt?.toISOString() ?? null)
    this.assertValidTimeRange(startsAt, endsAt)

    return this.examsRepository.update(id, dto)
  }

  async remove(id: string, scope: UniversityScope) {
    await this.findOne(id, scope)
    await this.examsRepository.remove(id)
  }

  private assertValidTimeRange(startsAt: string, endsAt?: string | null): void {
    if (!endsAt) return
    if (new Date(endsAt) <= new Date(startsAt)) {
      throw new BadRequestException('End time must be after the start time')
    }
  }

  /** Sends the one reminder for each unreminded exam in the next 14 days. */
  async sendDueReminders(now = new Date()): Promise<void> {
    if (!this.features.isEnabled('examReminders')) return
    const until = this.reminderWindowEnd(now)

    // One exam failing must not hold up the rest: an exam that starts before the next run would
    // otherwise never be reminded. Its claim is released, so a later run retries it.
    const dueExams = await this.examsRepository.findDueForReminder(now, until)
    for (const exam of dueExams) {
      await this.sendReminder(exam, now).catch(() =>
        this.logger.warn(`Exam reminder for ${exam.id} failed; next run will retry`),
      )
    }

    // After the first pass, so an exam whose first reminder just went out, already this close, is
    // stamped for both and does not get a second message tonight.
    const finalUntil = this.finalReminderWindowEnd(now)
    const closeExams = await this.examsRepository.findDueForFinalReminder(now, finalUntil)
    for (const exam of closeExams) {
      await this.sendFinalReminder(exam, now).catch(() =>
        this.logger.warn(`Final exam reminder for ${exam.id} failed; next run will retry`),
      )
    }
  }

  async remindIfDue(exam: ExamForReminder, now: Date): Promise<void> {
    if (
      !this.features.isEnabled('examReminders') ||
      exam.reminderSentAt ||
      exam.startsAt < now ||
      exam.startsAt >= this.reminderWindowEnd(now)
    ) {
      return
    }

    try {
      await this.sendReminder(exam, now)
    } catch {
      this.logger.warn('Exam reminder failed; nightly job will retry')
    }
  }

  private finalReminderWindowEnd(now: Date): Date {
    return new Date(now.getTime() + EXAM_FINAL_REMINDER_LEAD_HOURS * 60 * 60 * 1000)
  }

  private reminderWindowEnd(now: Date): Date {
    const until = new Date(now)
    until.setUTCDate(until.getUTCDate() + EXAM_REMINDER_LEAD_DAYS)
    return until
  }

  private async sendReminder(exam: ExamForReminder, now: Date): Promise<void> {
    const alreadyClose = exam.startsAt < this.finalReminderWindowEnd(now)
    const claimed = alreadyClose
      ? await this.examsRepository.claimReminder(exam.id, now, true)
      : await this.examsRepository.claimReminder(exam.id, now)
    if (!claimed) return

    let recipientIds: string[]
    try {
      recipientIds = await this.myCoursesService.findStudentIdsTaking(exam.course, now)
      await this.notificationsService.notifyExamReminder(
        exam.id,
        exam.course.code,
        exam.title,
        exam.startsAt,
        recipientIds,
      )
    } catch (error) {
      await this.examsRepository.releaseReminder(exam.id, alreadyClose)
      throw error
    }
    this.logger.log(`Sent exam reminder for ${exam.id} to ${recipientIds.length} student(s)`)
  }

  private async sendFinalReminder(exam: ExamForReminder, now: Date): Promise<void> {
    if (!(await this.examsRepository.claimFinalReminder(exam.id, now))) return

    let recipientIds: string[]
    try {
      recipientIds = await this.myCoursesService.findStudentIdsTaking(exam.course, now)
      await this.notificationsService.notifyExamFinalReminder(
        exam.id,
        exam.course.code,
        exam.title,
        exam.startsAt,
        recipientIds,
      )
    } catch (error) {
      await this.examsRepository.releaseFinalReminder(exam.id)
      throw error
    }
    this.logger.log(`Sent final exam reminder for ${exam.id} to ${recipientIds.length} student(s)`)
  }
}
