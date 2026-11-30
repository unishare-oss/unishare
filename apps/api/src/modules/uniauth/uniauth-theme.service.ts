import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common'
import { PrismaService } from '@/prisma/prisma.service'
import { auth } from '@/auth/auth.config'
import { UNIAUTH_PROVIDER_ID, uniauthConfig } from '@/auth/uniauth-config'
import { isThemeId } from '@unishare-oss/unitheme'

const SIGN_IN_AGAIN = 'Sign in again to sync your theme'

@Injectable()
export class UniauthThemeService {
  private readonly logger = new Logger(UniauthThemeService.name)

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reads, or with `theme` saves, the student's theme in uniauth.
   *
   * A refused sign-in (uniauth will not refresh the token, or its introspection calls it inactive,
   * as happens once the uniauth session behind it has ended) is a 401: the student has to sign in
   * again, which is not a server fault. Only uniauth being unreachable or failing is a 503.
   */
  async exchange(userId: string, theme?: string) {
    const account = await this.prisma.account.findFirst({
      where: { userId, providerId: UNIAUTH_PROVIDER_ID },
      select: { id: true },
    })
    if (!account) throw new UnauthorizedException('Sign in with UniAuth to sync your theme')

    let accessToken: string | undefined
    try {
      // Better Auth refreshes expired OAuth tokens. Tokens and client secrets never enter the browser.
      ;({ accessToken } = await auth.api.getAccessToken({
        body: { accountId: account.id, userId },
      }))
    } catch (err) {
      this.logger.warn(`Theme sync for ${userId}: no access token (${describe(err)})`)
      throw new UnauthorizedException(SIGN_IN_AGAIN)
    }

    let response: Response
    try {
      const endpoint = new URL('/api/preferences/theme/exchange', uniauthConfig.issuer)
      response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${Buffer.from(`${encodeURIComponent(uniauthConfig.clientId)}:${encodeURIComponent(uniauthConfig.clientSecret)}`).toString('base64')}`,
        },
        body: JSON.stringify({ accessToken, ...(theme ? { theme } : {}) }),
      })
    } catch (err) {
      this.logger.warn(`Theme sync for ${userId}: uniauth unreachable (${describe(err)})`)
      throw unavailable()
    }

    if (response.status === 401 || response.status === 403) {
      this.logger.warn(`Theme sync for ${userId}: uniauth refused the token (${response.status})`)
      throw new UnauthorizedException(SIGN_IN_AGAIN)
    }
    if (!response.ok) {
      this.logger.warn(`Theme sync for ${userId}: uniauth answered ${response.status}`)
      throw unavailable()
    }
    const data = (await response.json().catch(() => null)) as { theme: unknown } | null
    if (!data || (data.theme !== null && !isThemeId(data.theme))) {
      this.logger.warn(`Theme sync for ${userId}: uniauth sent an unknown theme`)
      throw unavailable()
    }
    return { theme: data.theme as string | null }
  }
}

function unavailable() {
  return new ServiceUnavailableException('Could not sync your theme. Try again later.')
}

/** The error's name and status, never its body or message, which may echo a token. */
function describe(err: unknown) {
  const e = err as {
    name?: string
    status?: unknown
    statusCode?: unknown
    body?: { code?: unknown }
  }
  return [e?.name, e?.status ?? e?.statusCode, e?.body?.code].filter(Boolean).join(' ') || 'unknown'
}
