import { describe, expect, it } from 'vitest'
import { noticeStatus } from './notice-status'

const now = new Date('2026-12-01T12:00:00.000Z')

describe('noticeStatus', () => {
  it('is live once started and before its end', () => {
    expect(noticeStatus({ startsAt: '2026-12-01T11:00:00.000Z', endsAt: null }, now)).toBe('live')
    expect(
      noticeStatus(
        { startsAt: '2026-12-01T11:00:00.000Z', endsAt: '2026-12-01T13:00:00.000Z' },
        now,
      ),
    ).toBe('live')
  })

  it('is scheduled before it starts', () => {
    expect(noticeStatus({ startsAt: '2026-12-01T13:00:00.000Z' }, now)).toBe('scheduled')
  })

  it('is ended from its end time on', () => {
    expect(
      noticeStatus(
        { startsAt: '2026-12-01T10:00:00.000Z', endsAt: '2026-12-01T12:00:00.000Z' },
        now,
      ),
    ).toBe('ended')
  })
})
