import type { SiteNoticeEntity } from '@/src/lib/api/generated/unishareAPI.schemas'

export type NoticeStatus = 'live' | 'scheduled' | 'ended'

/** Whether a notice is showing now, waiting for its start, or over. */
export function noticeStatus(
  notice: Pick<SiteNoticeEntity, 'startsAt' | 'endsAt'>,
  now = new Date(),
): NoticeStatus {
  if (notice.endsAt && new Date(notice.endsAt) <= now) return 'ended'
  if (new Date(notice.startsAt) > now) return 'scheduled'
  return 'live'
}
