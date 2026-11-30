import { readFeature } from '@/config/features'
import { betterAuth, type BetterAuthPlugin } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { openAPI, admin, anonymous, genericOAuth } from 'better-auth/plugins'
import { generateGuestDisplayName } from './guest-display-name'
import { ac, roles } from '../lib/permissions'
import { UserRole } from '../generated/prisma/client'
import { AuditAction } from '../modules/audit/audit.actions'
import { clientIp, createAuditHooks, recordSafely } from './audit-hooks'
import { PrismaClient } from '../generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { uniauthConfig, UNIAUTH_PROVIDER_ID } from './uniauth-config'
import { verifiedIdTokenClaims } from './shared-terms'
import {
  copyFromUniauthIdToken,
  mapUniauthProfile,
  uniauthSidFromIdToken,
  withoutAvatarPlaceholder,
} from './uniauth-sign-in'

const isProduction = process.env.NODE_ENV === 'production'

// Better Auth also signs in (or links) with an ID token posted straight from the client, because
// discovery gives the uniauth provider its keys. Unishare never does that: sign-in is always the
// redirect, which brings a fresh token. Refusing it stops a user replaying an older, still-valid
// token (from /get-access-token) to bring back a university uniauth has since removed.
const refuseClientIdTokens = {
  id: 'refuse-client-id-tokens',
  hooks: {
    before: [
      {
        matcher: (ctx) =>
          (ctx.path === '/sign-in/social' || ctx.path === '/link-social') && !!ctx.body?.idToken,
        handler: createAuthMiddleware(async () => {
          throw new APIError('BAD_REQUEST', {
            code: 'ID_TOKEN_SIGN_IN_DISABLED',
            message: 'Sign in through uniauth',
          })
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin

// Read at import, before the config module, so it parses the variable the same way the flags do.
export const isMcpEnabled = readFeature(process.env, 'mcp')

if (isProduction) {
  const required = ['DATABASE_URL', 'BETTER_AUTH_SECRET', 'BETTER_AUTH_URL', 'FRONTEND_URL']
  for (const key of required) {
    if (!process.env[key]) {
      throw new Error(`Missing required environment variable in production: ${key}`)
    }
  }
}

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL as string,
})

const prisma = new PrismaClient({ adapter })

const trustedOrigins = [
  'http://localhost:3000',
  ...(process.env.NODE_ENV !== 'production' ? ['http://127.0.0.1:3000'] : []),
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),
]

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  // Errors with no sign-in to return to (e.g. a callback without state). Sign-ins pass
  // errorCallbackURL=/auth/return themselves; the page handles both the same way.
  onAPIError: {
    errorURL: `${process.env.FRONTEND_URL ?? 'http://localhost:3000'}/auth/return`,
  },
  advanced: {
    // Host-only cookies on the web origin (BETTER_AUTH_URL is the web app, which proxies
    // /api to the API), so no other *.psstee.dev app ever receives unishare's session.
    // The prefix renamed them when they stopped being set on .psstee.dev: browsers still
    // holding the old domain-wide cookies simply don't send a name unishare reads.
    cookiePrefix: 'unishare',
    // The visitor's address for rate limits and session records. X-Forwarded-For, the
    // default, names an internal hop (every request comes through the Cloudflare tunnel and
    // the web's /api proxy), which put every visitor in one bucket. See common/client-ip.ts.
    ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
  },
  // Better Auth answers /api/auth/* from middleware, before any Nest guard, so the global
  // per-visitor limit never sees these routes; this limiter covers them. Per address and path,
  // per pod. Sign-in paths keep Better Auth's own 3 per 10 seconds, except as set below.
  rateLimit: {
    window: 60,
    max: 300,
    customRules: {
      // Called on every page, and a campus shares one address.
      '/get-session': { window: 60, max: 600 },
      // Each one creates a user, so a far tighter cap than other sign-ins.
      '/sign-in/anonymous': { window: 3600, max: 30 },
    },
  },
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  // Passwords and Google/Microsoft live only in uniauth: unishare signs users in through the
  // `uniauth` OIDC provider below and keeps just its own session.
  plugins: [
    genericOAuth({
      config: [
        {
          // Callback: <BETTER_AUTH_URL>/api/auth/callback/uniauth (a social provider in 1.7).
          providerId: UNIAUTH_PROVIDER_ID,
          discoveryUrl: `${uniauthConfig.issuer}/.well-known/openid-configuration`,
          clientId: uniauthConfig.clientId,
          clientSecret: uniauthConfig.clientSecret,
          authentication: 'basic',
          pkce: true,
          requireIdTokenVerification: true,
          scopes: ['openid', 'profile', 'email', 'offline_access'],
          // Name, avatar and university are uniauth's: refreshed on every sign-in (the
          // university by the session hook below).
          overrideUserInfo: true,
          mapProfileToUser: mapUniauthProfile,
          // The web app's silent check signs in with additionalParams { prompt: 'none' }:
          // uniauth answers instantly (signed in) or with login_required.
        },
      ],
    }),
    admin({
      ac,
      roles,
      defaultRole: UserRole.STUDENT,
      adminRoles: [UserRole.ADMIN],
    }),
    anonymous({
      emailDomainName: 'guest.unishare.app',
      generateName: () => generateGuestDisplayName(),
    }),
    refuseClientIdTokens,
    ...(isProduction ? [] : [openAPI()]),
  ],
  trustedOrigins,
  hooks: createAuditHooks(prisma),
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAgeUnitInMilliseconds: 60 * 60 * 1000,
    additionalFields: {
      displayName: {
        type: 'string' as const,
        required: false,
        input: false,
        returned: true,
      },
      isViewOnly: {
        type: 'boolean' as const,
        required: false,
        defaultValue: false,
        input: false,
        returned: true,
      },
      uniauthSid: {
        type: 'string' as const,
        required: false,
        input: false,
        returned: false,
      },
    },
  },
  user: {
    deleteUser: {
      enabled: true,
      // A person deleting their own account. Admin removals are audited by the after hook.
      afterDelete: async (user, request) => {
        recordSafely(prisma, {
          action: AuditAction.UserDelete,
          actorId: user.id,
          actorName: user.name,
          actorRole: (user as { role?: string }).role ?? null,
          targetType: 'user',
          targetId: user.id,
          metadata: { self: true },
          ip: clientIp(request?.headers),
          userAgent: request?.headers.get('user-agent') ?? null,
        })
      },
    },
    additionalFields: {
      role: {
        type: 'string',
        defaultValue: 'STUDENT',
        input: false,
        returned: true,
      },
      departmentId: {
        type: 'string',
        required: false,
        input: false,
        returned: true,
      },
      // Only uniauth sets it (sign-in and identity events), never update-user.
      universityId: {
        type: 'string',
        required: false,
        input: false,
        returned: true,
      },
      unicorpTermsVersion: { type: 'number', required: false, input: false, returned: true },
      unicorpTermsAcceptedAt: { type: 'date', required: false, input: false, returned: true },
      consentGivenAt: {
        type: 'date',
        required: false,
        input: false,
        returned: true,
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // Remember which uniauth session this sign-in came from (the ID token's sid, which
        // Better Auth has just saved on the account), so a back-channel logout for one device
        // ends only this device's unishare sessions. Guests have no uniauth account.
        before: async (session, ctx) => {
          // Suspended on uniauth: no new sessions (uniauth refuses the sign-in too; this closes the gap until its event).
          const holder = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { identityStatus: true, universityId: true },
          })
          if (holder?.identityStatus === 'suspended') return false
          const accounts = ctx ? await ctx.context.internalAdapter.findAccounts(session.userId) : []
          const uniauth = accounts.find((a) => a.providerId === UNIAUTH_PROVIDER_ID)
          const uniauthSid = uniauthSidFromIdToken(uniauth?.idToken)
          // input:false profile fields are intentionally filtered by Better Auth; copy verified
          // evidence and the university explicitly.
          await copyFromUniauthIdToken(
            prisma,
            { id: session.userId, universityId: holder?.universityId ?? null },
            uniauth,
            verifiedIdTokenClaims,
          )
          return { data: uniauthSid ? { ...session, uniauthSid } : session }
        },
        // Guests get a session per visit and are not worth a row each; a real sign-in is.
        after: async (session, ctx) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { name: true, role: true, isAnonymous: true },
          })
          if (!user || user.isAnonymous) return
          recordSafely(prisma, {
            action: AuditAction.AuthSignIn,
            actorId: session.userId,
            actorName: user.name,
            actorRole: user.role,
            targetType: 'user',
            targetId: session.userId,
            ip: session.ipAddress ?? null,
            userAgent: session.userAgent ?? ctx?.request?.headers.get('user-agent') ?? null,
          })
        },
      },
    },
    user: {
      create: {
        before: async (user) => ({ data: withoutAvatarPlaceholder(user) }),
        // Guest access keeps its existing app-only acceptance; signed-in people use UniAuth's shared record.
        after: async (user) => {
          if ((user as { isAnonymous?: boolean }).isAnonymous && !user.consentGivenAt) {
            await prisma.user.update({
              where: { id: user.id },
              data: { consentGivenAt: new Date() },
            })
          }
        },
      },
      update: {
        before: async (data) => ({ data: withoutAvatarPlaceholder(data) }),
      },
    },
  },
})

export type Auth = typeof auth
export type UserSession = typeof auth.$Infer.Session
