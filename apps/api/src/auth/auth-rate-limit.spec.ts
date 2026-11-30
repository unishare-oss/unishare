import { auth } from './auth.config'

/**
 * Better Auth serves /api/auth/* before Nest's guards run, so its own limiter is the only one on
 * those routes. These pin the settings that make it count visitors, not one shared bucket.
 */
describe('Better Auth rate limiting', () => {
  const options = auth.options

  it("reads the visitor's address from Cloudflare, not X-Forwarded-For's internal hop", () => {
    expect(options.advanced?.ipAddress?.ipAddressHeaders).toEqual(['cf-connecting-ip'])
  })

  it('caps guest sign-ups, which each create a user, far below other sign-ins', () => {
    expect(options.rateLimit?.customRules?.['/sign-in/anonymous']).toEqual({
      window: 3600,
      max: 30,
    })
  })

  it('allows the session check, made on every page, more than the default', () => {
    const rule = options.rateLimit?.customRules?.['/get-session'] as { max: number }
    expect(rule.max).toBeGreaterThan(options.rateLimit!.max!)
  })
})
