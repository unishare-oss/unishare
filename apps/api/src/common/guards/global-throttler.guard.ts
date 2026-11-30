import { ExecutionContext, Injectable } from '@nestjs/common'
import { ThrottlerGuard } from '@nestjs/throttler'
import { clientIp } from '@/common/client-ip'

/** The throttler every route counts against, on top of any route's own limit. */
export const GLOBAL_THROTTLER = 'global'

/**
 * A ceiling on requests per minute for each visitor, across every route.
 *
 * Counted per signed-in account, so a campus behind one NAT address is not one visitor. A
 * signed-out visitor is counted by the address Cloudflare saw. A request with neither came from
 * inside the cluster (server-side rendering, probes, Prometheus) and is not counted.
 *
 * Runs after the auth guard (see the APP_GUARD order in AppModule), so the session is known.
 * Routes keep their own, tighter limits through UserThrottlerGuard; this one only enforces
 * the `global` throttler and the other only the rest.
 */
@Injectable()
export class GlobalThrottlerGuard extends ThrottlerGuard {
  async onModuleInit() {
    await super.onModuleInit()
    this.throttlers = this.throttlers.filter((t) => t.name === GLOBAL_THROTTLER)
  }

  protected async shouldSkip(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Record<string, any>>()
    return !(await this.tracker(req))
  }

  protected async getTracker(req: Record<string, any>): Promise<string> {
    return (await this.tracker(req)) ?? 'internal'
  }

  /** One allowance per visitor, shared by every route, not one per route. */
  protected generateKey(_context: ExecutionContext, suffix: string, name: string): string {
    return `${name}-${suffix}`
  }

  private async tracker(req: Record<string, any>): Promise<string | null> {
    const userId =
      (req.mcpSession?.userId as string | undefined) ??
      (req.session?.user?.id as string | undefined)
    if (userId) return `user:${userId}`
    const ip = clientIp(req.headers)
    return ip ? `ip:${ip}` : null
  }
}
