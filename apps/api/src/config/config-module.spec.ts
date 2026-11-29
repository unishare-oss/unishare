import { Injectable, Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { CONFIG_MODULE_OPTIONS } from './env.schema'

@Injectable()
class Reader {
  constructor(readonly config: ConfigService) {}
}

/** A feature module that imports ConfigModule itself, as ChatModule and LinkPreviewModule do. */
@Module({ imports: [ConfigModule], providers: [Reader], exports: [Reader] })
class FeatureModule {}

/**
 * The app's config module as it is really wired, not just `validateEnv` on its own: what a
 * service reads through ConfigService is what counts.
 */
describe('ConfigModule as the app sets it up', () => {
  const saved = { ...process.env }
  afterEach(() => {
    process.env = { ...saved }
  })

  async function readerWith(env: Record<string, string>) {
    // Starts from an empty environment for the same reason.
    process.env = { NODE_ENV: 'test', ...env }
    const module = await Test.createTestingModule({
      // ignoreEnvFile: only the variables set here, never a developer's local .env (and its secrets).
      imports: [
        ConfigModule.forRoot({ ...CONFIG_MODULE_OPTIONS, ignoreEnvFile: true }),
        FeatureModule,
      ],
    }).compile()
    return module.get(Reader).config
  }

  it('gives a blank variable as unset, not as an empty string', async () => {
    const config = await readerWith({ AI_EMBEDDING_DIMENSIONS: '', AI_SUMMARY_BASE_URL: '  ' })

    expect(config.get('AI_EMBEDDING_DIMENSIONS')).toBeUndefined()
    expect(config.get('AI_SUMMARY_BASE_URL')).toBeUndefined()
  })

  it('gives parsed values and defaults', async () => {
    const config = await readerWith({ ACADEMIC_START_MONTH: '6' })

    expect(config.get('ACADEMIC_START_MONTH')).toBe(6)
    expect(config.get('REDIS_URL')).toBe('redis://localhost:6379')
  })

  it('still gives variables the schema does not know', async () => {
    const config = await readerWith({ SOMETHING_ELSE: 'kept' })

    expect(config.get('SOMETHING_ELSE')).toBe('kept')
  })
})
