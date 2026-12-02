import { describe, expect, it } from 'vitest'
import { format } from 'date-fns'
import { localizeDates } from './localize-dates'

const ISO = '2026-12-10T02:00:00.000Z'

const withText = (text: unknown) => [
  { version: '1.0', createSurface: { surfaceId: 's' } },
  {
    version: '1.0',
    updateComponents: {
      surfaceId: 's',
      components: [
        { id: 'root', component: 'Column', children: ['when'] },
        { id: 'when', component: 'Text', text },
      ],
    },
  },
]

const textOf = (messages: Record<string, unknown>[]) =>
  (
    messages[1].updateComponents as { components: { id: string; text?: unknown }[] }
  ).components.find((c) => c.id === 'when')?.text

describe('localizeDates', () => {
  it('writes a literal date the way date-fns does, in the browser’s time zone', () => {
    const out = localizeDates(
      withText({ '@call': 'formatDate', args: { value: ISO, format: 'E d MMM, HH:mm' } }),
    )
    // Whatever the machine's zone is, it is the zone date-fns uses everywhere else in the app.
    expect(textOf(out)).toBe(format(new Date(ISO), 'E d MMM, HH:mm'))
  })

  it('leaves text, paths and calls it cannot format as they were', () => {
    for (const text of [
      'Final',
      { '@path': '/c/0/back' },
      { '@call': 'formatDate', args: { value: 'not a date', format: 'HH:mm' } },
      { '@call': 'formatDate', args: { value: { '@path': '/when' }, format: 'HH:mm' } },
      { '@call': 'formatNumber', args: { value: ISO } },
    ]) {
      expect(textOf(localizeDates(withText(text)))).toEqual(text)
    }
  })

  it('does not change the messages it was given', () => {
    const input = withText({ '@call': 'formatDate', args: { value: ISO, format: 'HH:mm' } })
    const before = JSON.stringify(input)
    localizeDates(input)
    expect(JSON.stringify(input)).toBe(before)
  })

  it('passes other messages through untouched', () => {
    const input = withText('plain')
    expect(localizeDates(input)[0]).toBe(input[0])
  })
})
