import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createHash } from 'node:crypto'
import Redis from 'ioredis'

const KEY_PREFIX = 'link-preview:'
/** A page's title and image rarely change, and a stale card for a day is harmless. */
export const PREVIEW_TTL_SECONDS = 24 * 60 * 60
/** Long enough that a broken link viewed over and over is fetched a few times an hour, not each view. */
export const FAILURE_TTL_SECONDS = 10 * 60

/** What a lookup found: a preview, or the reason a link has none. */
export type CachedPreview = { ok: true; preview: object } | { ok: false; message: string }

/**
 * Link previews kept in Redis, shared by every API pod, so a link in a popular post is fetched
 * from its site once a day rather than once a view.
 *
 * Best effort on both sides: a miss, a Redis outage or a bad entry all just mean the page is
 * fetched again. The connection gives up at once when Redis is down instead of queueing, so a
 * preview never waits on a cache it cannot reach.
 */
@Injectable()
export class LinkPreviewCache implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LinkPreviewCache.name)
  private redis?: Redis

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    this.redis = new Redis(this.config.get<string>('REDIS_URL', 'redis://localhost:6379'), {
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
    })
    // Without this an 'error' event is an uncaught exception and takes the API down.
    this.redis.on('error', (err: Error) => this.logger.warn(`Link preview cache: ${err.message}`))
  }

  onModuleDestroy() {
    this.redis?.disconnect()
  }

  async get(url: string): Promise<CachedPreview | null> {
    if (!this.redis) return null
    try {
      const raw = await this.redis.get(this.key(url))
      if (!raw) return null
      const entry = JSON.parse(raw) as CachedPreview
      return entry && typeof entry === 'object' && typeof entry.ok === 'boolean' ? entry : null
    } catch {
      return null
    }
  }

  async set(url: string, entry: CachedPreview): Promise<void> {
    if (!this.redis) return
    const ttl = entry.ok ? PREVIEW_TTL_SECONDS : FAILURE_TTL_SECONDS
    try {
      await this.redis.set(this.key(url), JSON.stringify(entry), 'EX', ttl)
    } catch {
      // Not cached this time; the next view fetches it again.
    }
  }

  /** Hashed, so a 2000-character URL makes a short key and no URL text ends up in a key name. */
  private key(url: string): string {
    return KEY_PREFIX + createHash('sha256').update(url).digest('hex')
  }
}
