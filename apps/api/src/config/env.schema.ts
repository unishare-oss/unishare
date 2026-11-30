import { z } from 'zod'
import { FEATURE_NAMES, FEATURES, readFeature } from './features'

/**
 * Every environment variable the API reads, checked once at startup.
 *
 * A wrong or missing value stops the API with a list of what is wrong, instead of failing on the
 * first request that needs it. The parsed values, defaults included, are what `ConfigService.get`
 * returns, and unset keys also get their default in `process.env`.
 *
 * Rules kept deliberately loose, so validation changes no running deployment:
 * - a key is required only if the API already fails to start without it;
 * - blank values count as unset, as the code treated them before;
 * - unknown keys pass through (Kubernetes, OTEL and Node set plenty of their own).
 *
 * Under `NODE_ENV=test` nothing is required: unit tests and the offline OpenAPI build run without
 * a database, storage or uniauth.
 */

export const REDIS_URL_DEFAULT = 'redis://localhost:6379'
/** Requests a minute per visitor across all routes (GlobalThrottlerGuard). */
export const RATE_LIMIT_DEFAULT = 300

/** Blank and whitespace-only values mean "not set". */
const blank = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value

// Scheme-checked: `new URL` alone reads "localhost:6379" as a URL whose scheme is "localhost:".
const HTTP = /^https?$/
const httpUrl = () => z.url({ protocol: HTTP })
const optionalUrl = () => z.preprocess(blank, httpUrl().optional())
const optionalDbUrl = () => z.preprocess(blank, z.url({ protocol: /^postgres(ql)?$/ }).optional())
const optionalString = () => z.preprocess(blank, z.string().optional())
const int = (min: number, max = Number.MAX_SAFE_INTEGER) =>
  z.coerce.number().int().min(min).max(max)

const schema = z.looseObject({
  NODE_ENV: z.preprocess(blank, z.enum(['development', 'production', 'test']).optional()),
  PORT: z.preprocess(blank, int(1, 65535).default(3001)),

  // Database and cache
  DATABASE_URL: optionalDbUrl(),
  SHADOW_DATABASE_URL: optionalDbUrl(),
  REDIS_URL: z.preprocess(blank, z.url({ protocol: /^rediss?$/ }).default(REDIS_URL_DEFAULT)),

  // Auth
  BETTER_AUTH_SECRET: optionalString(),
  BETTER_AUTH_URL: optionalUrl(),
  FRONTEND_URL: z.preprocess(blank, httpUrl().default('http://localhost:3000')),
  UNIAUTH_ISSUER: optionalUrl(),
  UNIAUTH_CLIENT_ID: optionalString(),
  UNIAUTH_CLIENT_SECRET: optionalString(),
  UNIAUTH_DIRECTORY_CLIENT_ID: optionalString(),
  UNIAUTH_DIRECTORY_CLIENT_SECRET: optionalString(),
  UNIAUTH_EVENTS_EXTRA_AUDIENCES: optionalString(),
  UNIAUTH_RECONCILE_HOURS: z.preprocess(blank, z.coerce.number().positive().optional()),
  MCP_AUTH_ISSUER: optionalUrl(),

  // Storage
  S3_ENDPOINT: optionalUrl(),
  S3_INTERNAL_ENDPOINT: optionalUrl(),
  S3_REGION: optionalString(),
  S3_BUCKET: optionalString(),
  S3_ACCESS_KEY_ID: optionalString(),
  S3_SECRET_ACCESS_KEY: optionalString(),
  STORAGE_PUBLIC_URL: optionalUrl(),
  S3_BUCKET_QUOTA_BYTES: z.preprocess(blank, int(1).optional()),

  // AI: unset provider means the feature answers 503, as before
  AI_SUMMARY_PROVIDER: z.preprocess(blank, z.enum(['gemini', 'groq', 'ollama']).optional()),
  AI_SUMMARY_API_KEY: optionalString(),
  AI_SUMMARY_MODEL: optionalString(),
  AI_SUMMARY_BASE_URL: optionalUrl(),
  AI_SUMMARY_ENDPOINT: optionalUrl(),
  AI_SUMMARY_THINKING_HEADROOM: z.preprocess(blank, int(0).optional()),
  AI_EMBEDDING_PROVIDER: z.preprocess(blank, z.enum(['ollama']).optional()),
  AI_EMBEDDING_ENDPOINT: optionalUrl(),
  AI_EMBEDDING_MODEL: optionalString(),
  AI_EMBEDDING_DIMENSIONS: z.preprocess(blank, int(1).optional()),

  // Assistant: no key means it answers 503, as the AI features above do
  ASSISTANT_GEMINI_API_KEY: optionalString(),
  ASSISTANT_GEMINI_BASE_URL: optionalUrl(),
  ASSISTANT_MODEL: optionalString(),

  // Decks (Presenton)
  PRESENTON_BASE_URL: optionalUrl(),
  PRESENTON_API_KEY: optionalString(),
  PRESENTON_ADMIN_USERNAME: optionalString(),
  PRESENTON_ADMIN_PASSWORD: optionalString(),
  PRESENTON_ACCOUNT_SECRET: optionalString(),
  DECK_EDITOR_URL: optionalUrl(),

  // Abuse limits
  RATE_LIMIT_PER_MINUTE: z.preprocess(blank, int(1).default(RATE_LIMIT_DEFAULT)),

  // Academic calendar and realtime
  ACADEMIC_START_MONTH: z.preprocess(blank, int(1, 12).default(9)),
  COLLAB_GC_DELAY_MS: z.preprocess(blank, int(0).optional()),

  // Telemetry
  OTEL_EXPORTER_OTLP_ENDPOINT: optionalUrl(),
  OTEL_SERVICE_NAME: optionalString(),
  OTEL_SDK_DISABLED: optionalString(),

  // Feature flags: checked by readFeature below, so a typo is an error rather than "on".
  ...Object.fromEntries(FEATURE_NAMES.map((f) => [FEATURES[f].env, optionalString()])),
})

/** Missing these already stops the API today (constructors and import-time checks). */
const REQUIRED_OUTSIDE_TESTS = [
  'DATABASE_URL',
  'UNIAUTH_ISSUER',
  'UNIAUTH_CLIENT_ID',
  'UNIAUTH_CLIENT_SECRET',
  'S3_ENDPOINT',
  'S3_BUCKET',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
  'STORAGE_PUBLIC_URL',
] as const

/** Set both or neither: one alone is a half-configured feature that fails later. */
const PAIRS = [
  ['UNIAUTH_DIRECTORY_CLIENT_ID', 'UNIAUTH_DIRECTORY_CLIENT_SECRET'],
  ['PRESENTON_ADMIN_USERNAME', 'PRESENTON_ADMIN_PASSWORD'],
] as const

export type Env = z.infer<typeof schema>

/** Every key the schema knows, for the `.env.example` check. */
export const ENV_KEYS = Object.keys(schema.shape)

/**
 * Parses and checks the environment. Passed to `ConfigModule.forRoot({ validate })`.
 *
 * The message lists keys and what is wrong with them, never their values, since many are secrets.
 */
export function validateEnv(raw: Record<string, unknown>): Env {
  const problems: string[] = []
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push(`${issue.path.join('.')}: ${issue.message}`)
    }
  }

  // Checked on the raw input, not the parsed result, so one bad field does not hide the rest.
  const isSet = (key: string) => blank(raw[key]) !== undefined
  const nodeEnv = blank(raw.NODE_ENV)
  if (nodeEnv !== 'test') {
    for (const key of REQUIRED_OUTSIDE_TESTS) {
      if (!isSet(key)) problems.push(`${key}: required`)
    }
    if (nodeEnv === 'production' && !isSet('BETTER_AUTH_SECRET')) {
      problems.push('BETTER_AUTH_SECRET: required in production')
    }
  }
  for (const [a, b] of PAIRS) {
    if (isSet(a) !== isSet(b)) problems.push(`${a} and ${b}: set both or neither`)
  }
  for (const feature of FEATURE_NAMES) {
    try {
      readFeature(raw as Record<string, string | undefined>, feature)
    } catch (error) {
      problems.push((error as Error).message)
    }
  }

  if (problems.length > 0 || !parsed.success) {
    throw new Error(`Invalid environment:\n  - ${problems.join('\n  - ')}`)
  }
  return parsed.data
}

/**
 * How the app loads config. `skipProcessEnv`: ConfigService otherwise falls back to process.env
 * for a key the schema parsed to undefined, which would hand a blank variable back as ''. Unknown
 * keys pass through the schema, so nothing else is lost.
 */
export const CONFIG_MODULE_OPTIONS = {
  isGlobal: true,
  validate: validateEnv,
  skipProcessEnv: true,
} as const
