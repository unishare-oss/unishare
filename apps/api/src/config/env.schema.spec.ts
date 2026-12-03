import * as fs from 'fs'
import * as path from 'path'
import { ENV_KEYS, validateEnv } from './env.schema'

/** The minimum a deployment sets today, with made-up values. */
const DEPLOYED = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://unishare:pw@unishare-postgres:5432/unishare',
  BETTER_AUTH_SECRET: 'secret',
  UNIAUTH_ISSUER: 'https://auth.example.com/api/auth',
  UNIAUTH_CLIENT_ID: 'unishare',
  UNIAUTH_CLIENT_SECRET: 'client-secret',
  S3_ENDPOINT: 'https://s3.example.com',
  S3_BUCKET: 'unishare',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
  STORAGE_PUBLIC_URL: 'https://s3.example.com/unishare',
}

const problems = (env: Record<string, string>) => {
  try {
    validateEnv(env)
    return []
  } catch (error) {
    return (error as Error).message
      .split('\n')
      .slice(1)
      .map((line) => line.replace(/^\s+- /, ''))
  }
}

describe('validateEnv', () => {
  it('accepts a deployment and fills in the defaults', () => {
    const env = validateEnv(DEPLOYED)

    expect(env.REDIS_URL).toBe('redis://localhost:6379')
    expect(env.FRONTEND_URL).toBe('http://localhost:3000')
    expect(env.PORT).toBe(3001)
    expect(env.ACADEMIC_START_MONTH).toBe(9)
  })

  it('turns numbers into numbers', () => {
    const env = validateEnv({ ...DEPLOYED, PORT: '8080', ACADEMIC_START_MONTH: '6' })

    expect(env.PORT).toBe(8080)
    expect(env.ACADEMIC_START_MONTH).toBe(6)
  })

  it('keeps variables it does not know', () => {
    expect(validateEnv({ ...DEPLOYED, KUBERNETES_SERVICE_HOST: '10.0.0.1' })).toMatchObject({
      KUBERNETES_SERVICE_HOST: '10.0.0.1',
    })
  })

  it('treats a blank value as unset', () => {
    const env = validateEnv({ ...DEPLOYED, REDIS_URL: ' ', AI_SUMMARY_BASE_URL: '', PORT: '' })

    expect(env.REDIS_URL).toBe('redis://localhost:6379')
    expect(env.AI_SUMMARY_BASE_URL).toBeUndefined()
    expect(env.PORT).toBe(3001)
  })

  it('lists every missing required key at once', () => {
    expect(problems({ NODE_ENV: 'production' })).toEqual(
      expect.arrayContaining([
        'DATABASE_URL: required',
        'UNIAUTH_ISSUER: required',
        'S3_BUCKET: required',
        'STORAGE_PUBLIC_URL: required',
        'BETTER_AUTH_SECRET: required in production',
      ]),
    )
  })

  it('requires nothing under test', () => {
    expect(problems({ NODE_ENV: 'test' })).toEqual([])
  })

  it.each([
    ['a URL that is not one', { REDIS_URL: 'localhost:6379 ' }, 'REDIS_URL'],
    ['an unknown AI provider', { AI_SUMMARY_PROVIDER: 'openai' }, 'AI_SUMMARY_PROVIDER'],
    ['a month out of range', { ACADEMIC_START_MONTH: '13' }, 'ACADEMIC_START_MONTH'],
    ['a port that is not a number', { PORT: 'http' }, 'PORT'],
    ['a misspelt flag', { FEATURE_DECKS: 'flase' }, 'FEATURE_DECKS'],
    [
      'an Assistant proxy that is not a URL',
      { ASSISTANT_GEMINI_BASE_URL: 'proxy' },
      'ASSISTANT_GEMINI_BASE_URL',
    ],
  ])('refuses %s', (_case, override, key) => {
    expect(problems({ ...DEPLOYED, ...override }).join('\n')).toContain(key)
  })

  it('reads the Assistant settings', () => {
    const env = validateEnv({
      ...DEPLOYED,
      ASSISTANT_GEMINI_API_KEY: 'key',
      ASSISTANT_GEMINI_BASE_URL: 'https://gemini-proxy.example.com',
      ASSISTANT_MODEL: ' ',
    })

    expect(env.ASSISTANT_GEMINI_API_KEY).toBe('key')
    expect(env.ASSISTANT_GEMINI_BASE_URL).toBe('https://gemini-proxy.example.com')
    expect(env.ASSISTANT_MODEL).toBeUndefined()
  })

  it('wants both halves of a credential pair', () => {
    expect(problems({ ...DEPLOYED, PRESENTON_ADMIN_USERNAME: 'admin' })).toEqual([
      'PRESENTON_ADMIN_USERNAME and PRESENTON_ADMIN_PASSWORD: set both or neither',
    ])
  })

  it('reports every problem even when one field fails to parse', () => {
    const { S3_BUCKET: _dropped, ...withoutBucket } = DEPLOYED
    const found = problems({ ...withoutBucket, PORT: 'http', FEATURE_DECKS: 'flase' }).join('\n')

    expect(found).toContain('PORT')
    expect(found).toContain('S3_BUCKET: required')
    expect(found).toContain('FEATURE_DECKS')
  })

  it.each([
    ['a URL', { DATABASE_URL: 'not a url with hunter2' }, 'DATABASE_URL'],
    ['a flag', { FEATURE_DECKS: 'hunter2' }, 'FEATURE_DECKS'],
  ])('never puts a value in its message (%s)', (_case, override, key) => {
    const message = problems({ ...DEPLOYED, ...override }).join('\n')

    expect(message).toContain(key)
    expect(message).not.toContain('hunter2')
  })
})

describe('.env.example', () => {
  it('documents every variable the API reads', () => {
    const example = fs.readFileSync(path.join(__dirname, '../../.env.example'), 'utf8')
    const documented = new Set([...example.matchAll(/^#?\s*([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]))
    const missing = ENV_KEYS.filter((key) => !documented.has(key))

    expect(missing).toEqual([])
  })
})
