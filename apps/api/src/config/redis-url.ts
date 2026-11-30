import type { ConfigService } from '@nestjs/config'
import { REDIS_URL_DEFAULT } from './env.schema'

/**
 * The Redis to connect to. The schema already fills in the default; the fallback here is for unit
 * tests that build a service with a stub ConfigService and no validation.
 */
export function redisUrl(config: Pick<ConfigService, 'get'>): string {
  return config.get<string>('REDIS_URL') || REDIS_URL_DEFAULT
}
