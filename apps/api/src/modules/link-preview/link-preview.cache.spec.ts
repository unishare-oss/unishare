import { FAILURE_TTL_SECONDS, LinkPreviewCache, PREVIEW_TTL_SECONDS } from './link-preview.cache'

const redis = {
  get: jest.fn(),
  set: jest.fn(),
  on: jest.fn(),
  disconnect: jest.fn(),
}
const RedisCtor = jest.fn((..._args: unknown[]) => redis)

jest.mock('ioredis', () => ({
  __esModule: true,
  default: jest.fn((...args: unknown[]) => RedisCtor(...args)),
}))

const config = { get: (_key: string, fallback?: string) => fallback } as never

function started() {
  const cache = new LinkPreviewCache(config)
  cache.onModuleInit()
  return cache
}

describe('LinkPreviewCache', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    redis.set.mockResolvedValue('OK')
  })

  it('fails fast while Redis is down or silent', () => {
    started()
    expect(RedisCtor).toHaveBeenCalledWith(
      'redis://localhost:6379',
      expect.objectContaining({
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
        commandTimeout: 250,
        socketTimeout: 5000,
      }),
    )
  })

  it('keeps a preview for a day and a failure for ten minutes, under a hashed key', async () => {
    const cache = started()
    await cache.set('https://example.com/a', { ok: true, preview: { title: 'A' } })
    await cache.set('https://example.com/b', { ok: false, message: 'No preview for this link' })

    const [okKey, okValue, , okTtl] = redis.set.mock.calls[0]
    expect(okKey).toMatch(/^link-preview:[0-9a-f]{64}$/)
    expect(okKey).not.toContain('example.com')
    expect(JSON.parse(okValue)).toEqual({ ok: true, preview: { title: 'A' } })
    expect(okTtl).toBe(PREVIEW_TTL_SECONDS)
    expect(redis.set.mock.calls[1][3]).toBe(FAILURE_TTL_SECONDS)
  })

  it('reads back what it stored', async () => {
    const cache = started()
    redis.get.mockResolvedValue(JSON.stringify({ ok: true, preview: { title: 'A' } }))
    await expect(cache.get('https://example.com/a')).resolves.toEqual({
      ok: true,
      preview: { title: 'A' },
    })
  })

  it.each([
    ['Redis is down', () => redis.get.mockRejectedValue(new Error('Connection is closed'))],
    ['the entry is not JSON', () => redis.get.mockResolvedValue('{oops')],
    ['the entry has the wrong shape', () => redis.get.mockResolvedValue('{"title":"A"}')],
    ['a hit has no preview', () => redis.get.mockResolvedValue('{"ok":true}')],
    ['a hit has a null preview', () => redis.get.mockResolvedValue('{"ok":true,"preview":null}')],
    ['a hit has an array preview', () => redis.get.mockResolvedValue('{"ok":true,"preview":[]}')],
    ['a failure has no message', () => redis.get.mockResolvedValue('{"ok":false}')],
  ])('misses when %s', async (_case, arrange) => {
    const cache = started()
    arrange()
    await expect(cache.get('https://example.com/a')).resolves.toBeNull()
  })

  it('does not throw when a write fails', async () => {
    const cache = started()
    redis.set.mockRejectedValue(new Error('Connection is closed'))
    await expect(
      cache.set('https://example.com/a', { ok: true, preview: {} }),
    ).resolves.toBeUndefined()
  })

  it('misses, and stores nothing, before it is started', async () => {
    const cache = new LinkPreviewCache(config)
    await expect(cache.get('https://example.com/a')).resolves.toBeNull()
    await cache.set('https://example.com/a', { ok: true, preview: {} })
    expect(redis.set).not.toHaveBeenCalled()
  })
})
