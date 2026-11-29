import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { CreateSiteNoticeDto, UpdateSiteNoticeDto } from './site-notice.dto'

async function errorsFor<T extends object>(cls: new () => T, body: object) {
  const errors = await validate(plainToInstance(cls, body))
  return errors.map((e) => e.property)
}

describe('site notice DTOs', () => {
  it('accepts a plain announcement', async () => {
    await expect(
      errorsFor(CreateSiteNoticeDto, { kind: 'ANNOUNCEMENT', message: 'Exams are out' }),
    ).resolves.toEqual([])
  })

  it('rejects a message of only spaces', async () => {
    await expect(
      errorsFor(CreateSiteNoticeDto, { kind: 'ANNOUNCEMENT', message: '     ' }),
    ).resolves.toEqual(['message'])
  })

  it('trims the message', () => {
    const dto = plainToInstance(CreateSiteNoticeDto, { kind: 'MAINTENANCE', message: '  Down  ' })
    expect(dto.message).toBe('Down')
  })

  it('accepts an empty update', async () => {
    await expect(errorsFor(UpdateSiteNoticeDto, {})).resolves.toEqual([])
  })

  it('rejects null for fields a notice always has', async () => {
    await expect(
      errorsFor(UpdateSiteNoticeDto, { message: null, kind: null, startsAt: null }),
    ).resolves.toEqual(expect.arrayContaining(['message', 'kind', 'startsAt']))
  })

  it('allows null to clear the link, university and end', async () => {
    await expect(
      errorsFor(UpdateSiteNoticeDto, {
        linkUrl: null,
        linkLabel: null,
        universityId: null,
        endsAt: null,
      }),
    ).resolves.toEqual([])
  })
})
