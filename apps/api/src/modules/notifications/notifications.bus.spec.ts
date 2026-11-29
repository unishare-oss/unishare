import { Logger } from '@nestjs/common'
import { firstValueFrom } from 'rxjs'
import { NOTIFICATIONS_CHANNEL, NotificationsBus } from './notifications.bus'

/**
 * A stand-in for one Redis server: every connection subscribed to a channel hears each message
 * published to it, the publisher's own subscriber included, as with real Redis pub/sub.
 */
const broker = {
  subscribers: [] as FakeRedis[],
  failPublish: false,
  reset() {
    this.subscribers = []
    this.failPublish = false
  },
}

class FakeRedis {
  private handlers: Record<string, ((...args: string[]) => void)[]> = {}
  channels = new Set<string>()

  on(event: string, handler: (...args: string[]) => void) {
    ;(this.handlers[event] ??= []).push(handler)
    return this
  }

  emit(event: string, ...args: string[]) {
    for (const handler of this.handlers[event] ?? []) handler(...args)
  }

  duplicate() {
    return new FakeRedis()
  }

  subscribe(channel: string) {
    this.channels.add(channel)
    broker.subscribers.push(this)
    return Promise.resolve(1)
  }

  publish(channel: string, message: string) {
    if (broker.failPublish) return Promise.reject(new Error('redis down'))
    const listeners = broker.subscribers.filter((s) => s.channels.has(channel))
    for (const s of listeners) s.emit('message', channel, message)
    return Promise.resolve(listeners.length)
  }

  disconnect() {}
}

jest.mock('ioredis', () => ({
  __esModule: true,
  default: jest.fn(() => new FakeRedis()),
}))

const config = { get: (_key: string, fallback?: string) => fallback } as never

function startedBus() {
  const bus = new NotificationsBus(config)
  bus.onModuleInit()
  return bus
}

describe('NotificationsBus', () => {
  beforeEach(() => {
    broker.reset()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})
  })
  afterEach(() => jest.restoreAllMocks())

  it('reaches a student whose stream is open on another pod', async () => {
    const podA = startedBus()
    const podB = startedBus()
    const onB = firstValueFrom(podB.streamForUser('u1'))

    podA.publish('u1', { id: 'n1', message: 'Exam tomorrow' })

    expect(await onB).toEqual({ data: { id: 'n1', message: 'Exam tomorrow' } })
  })

  it('delivers once on the publishing pod, and only to that user', async () => {
    const bus = startedBus()
    const mine = jest.fn()
    const other = jest.fn()
    bus.streamForUser('u1').subscribe(mine)
    bus.streamForUser('u2').subscribe(other)

    bus.publish('u1', { id: 'n1' })
    await Promise.resolve()

    expect(mine).toHaveBeenCalledTimes(1)
    expect(other).not.toHaveBeenCalled()
  })

  it('falls back to this pod when the publish fails', async () => {
    const bus = startedBus()
    broker.failPublish = true
    const mine = firstValueFrom(bus.streamForUser('u1'))

    bus.publish('u1', { id: 'n1' })

    expect(await mine).toEqual({ data: { id: 'n1' } })
  })

  it('delivers on this pod alone when it was never started', async () => {
    const bus = new NotificationsBus(config)
    const mine = firstValueFrom(bus.streamForUser('u1'))

    bus.publish('u1', { id: 'n1' })

    expect(await mine).toEqual({ data: { id: 'n1' } })
  })

  it('ignores malformed messages and other channels', async () => {
    startedBus()
    const bus = startedBus()
    const mine = jest.fn()
    bus.streamForUser('u1').subscribe(mine)
    const sub = broker.subscribers.at(-1)!

    sub.emit('message', NOTIFICATIONS_CHANNEL, 'not json')
    sub.emit('message', NOTIFICATIONS_CHANNEL, JSON.stringify({ userId: 'u1' }))
    sub.emit('message', 'some:other', JSON.stringify({ userId: 'u1', data: {} }))

    expect(mine).not.toHaveBeenCalled()
  })
})
