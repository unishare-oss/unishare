import { redisUrl } from '@/config/redis-url'
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import Redis from 'ioredis'
import { Observable, Subject } from 'rxjs'
import { filter, map } from 'rxjs/operators'

export const NOTIFICATIONS_CHANNEL = 'notifications:events'

export interface NotificationEvent {
  userId: string
  data: object
}

function parseEvent(raw: string): NotificationEvent | null {
  try {
    const event = JSON.parse(raw) as Partial<NotificationEvent>
    return typeof event?.userId === 'string' && typeof event.data === 'object' && event.data
      ? { userId: event.userId, data: event.data }
      : null
  } catch {
    return null
  }
}

/**
 * Carries new notifications to the SSE streams on every API pod.
 *
 * A student's stream is open on one pod, but the notification can be made on any other (a
 * nightly job, a request that landed elsewhere). So each event is published to a Redis channel
 * that every pod subscribes to, and each pod hands it to its own open streams. The publishing
 * pod hears its own message back from Redis like the others, so it never delivers twice.
 *
 * The notification row is already saved before this runs; the bus only makes it show up live.
 * When Redis is unreachable, the event is delivered on this pod alone, which is what happened
 * before the bus existed, and everyone else sees it on their next fetch.
 */
@Injectable()
export class NotificationsBus implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsBus.name)
  private readonly events$ = new Subject<NotificationEvent>()
  private pub?: Redis
  private sub?: Redis

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    this.pub = new Redis(redisUrl(this.config))
    // A subscribed connection can do nothing else, so it gets its own.
    this.sub = this.pub.duplicate()
    // Without these an 'error' event is an uncaught exception and takes the API down.
    this.pub.on('error', (err: Error) => this.logger.error('Notifications redis error', err))
    this.sub.on('error', (err: Error) => this.logger.error('Notifications redis error', err))

    this.sub.on('message', (channel: string, raw: string) => {
      if (channel !== NOTIFICATIONS_CHANNEL) return
      const event = parseEvent(raw)
      if (event) this.events$.next(event)
      else this.logger.warn('Dropped a malformed notification event')
    })
    // Not awaited: the API should start even while Redis is down. ioredis queues the command and
    // subscribes again by itself after a reconnect.
    this.sub.subscribe(NOTIFICATIONS_CHANNEL).catch((err: Error) => {
      this.logger.error(`Could not subscribe to ${NOTIFICATIONS_CHANNEL}: ${err.message}`)
    })
  }

  onModuleDestroy() {
    this.sub?.disconnect()
    this.pub?.disconnect()
  }

  /**
   * Fire and forget: the caller's request does not wait on Redis, which during an outage can
   * take seconds of retries before it gives up.
   */
  publish(userId: string, data: object): void {
    const event = { userId, data }
    if (!this.pub) {
      // Not started as part of the app (a unit test, the offline spec build): this pod only.
      this.events$.next(event)
      return
    }
    this.pub.publish(NOTIFICATIONS_CHANNEL, JSON.stringify(event)).catch((err: Error) => {
      this.logger.warn(`Live notification delivered on this pod only: ${err.message}`)
      this.events$.next(event)
    })
  }

  streamForUser(userId: string): Observable<MessageEvent> {
    return this.events$.pipe(
      filter((e) => e.userId === userId),
      map((e) => ({ data: e.data }) as MessageEvent),
    )
  }
}
