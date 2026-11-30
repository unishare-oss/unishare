import { Controller, Get, INestApplication, Req } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import { SkipThrottle, Throttle, ThrottlerModule } from '@nestjs/throttler'
import type { AddressInfo } from 'net'
import type { Request } from 'express'
import { clientIp } from '@/common/client-ip'
import { GLOBAL_THROTTLER, GlobalThrottlerGuard } from './global-throttler.guard'
import { UserThrottlerGuard } from './user-throttler.guard'
import { UseGuards } from '@nestjs/common'

/** Stands in for the auth guard: a test sets the user with a header. */
const withUser = (req: Request & { session?: unknown }) => {
  const id = req.headers['x-test-user']
  if (typeof id === 'string') req.session = { user: { id } }
}

@Controller()
class TestController {
  @Get('a')
  a(@Req() req: Request) {
    withUser(req)
    return 'a'
  }

  @Get('b')
  b() {
    return 'b'
  }

  @Get('skipped')
  @SkipThrottle({ [GLOBAL_THROTTLER]: true })
  skipped() {
    return 'ok'
  }

  @Get('route-limited')
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  routeLimited() {
    return 'ok'
  }
}

describe('GlobalThrottlerGuard', () => {
  let app: INestApplication
  let base: string
  const LIMIT = 3

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [
            { ttl: 60_000, limit: 100 },
            { name: GLOBAL_THROTTLER, ttl: 60_000, limit: LIMIT },
          ],
        }),
      ],
      controllers: [TestController],
      providers: [{ provide: APP_GUARD, useClass: GlobalThrottlerGuard }, UserThrottlerGuard],
    }).compile()
    app = module.createNestApplication()
    // Sets the session before the guard runs, as the real auth guard does.
    app.use((req: Request, _res: unknown, next: () => void) => {
      withUser(req)
      next()
    })
    await app.listen(0)
    base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`
  })
  afterEach(() => app.close())

  const hit = (path: string, headers: Record<string, string> = {}) =>
    fetch(base + path, { headers }).then((r) => r.status)
  const times = async (n: number, path: string, headers?: Record<string, string>) => {
    const statuses: number[] = []
    for (let i = 0; i < n; i++) statuses.push(await hit(path, headers))
    return statuses
  }

  it('counts one allowance per visitor across all routes', async () => {
    const visitor = { 'cf-connecting-ip': '203.0.113.7' }
    expect(await times(2, '/a', visitor)).toEqual([200, 200])
    expect(await times(2, '/b', visitor)).toEqual([200, 429])
  })

  it('counts signed-in users by account, not by a shared campus address', async () => {
    const campus = { 'cf-connecting-ip': '203.0.113.9' }
    expect(await times(LIMIT, '/a', { ...campus, 'x-test-user': 'u1' })).toEqual([200, 200, 200])
    expect(await hit('/a', { ...campus, 'x-test-user': 'u2' })).toBe(200)
    expect(await hit('/a', { ...campus, 'x-test-user': 'u1' })).toBe(429)
  })

  it('does not count in-cluster calls, which carry no Cloudflare header', async () => {
    expect(await times(LIMIT + 2, '/a')).toEqual(Array(LIMIT + 2).fill(200))
  })

  it('honours SkipThrottle for the global throttler', async () => {
    const visitor = { 'cf-connecting-ip': '203.0.113.8' }
    expect(await times(LIMIT + 2, '/skipped', visitor)).toEqual(Array(LIMIT + 2).fill(200))
  })

  it("leaves a route's own limit to the route guard, without charging the global one twice", async () => {
    const visitor = { 'cf-connecting-ip': '203.0.113.10' }
    // Route limit 2 trips first; global (3) counted once per request.
    expect(await times(3, '/route-limited', visitor)).toEqual([200, 200, 429])
  })
})

describe('clientIp', () => {
  it("reads Cloudflare's header from either kind of headers", () => {
    expect(clientIp({ 'cf-connecting-ip': ' 198.51.100.4 ' })).toBe('198.51.100.4')
    expect(clientIp(new Headers({ 'cf-connecting-ip': '198.51.100.5' }))).toBe('198.51.100.5')
  })

  it('ignores X-Forwarded-For, whose first entry is an internal hop', () => {
    expect(clientIp({ 'x-forwarded-for': '10.42.0.15, 172.16.0.2' })).toBeNull()
  })
})
