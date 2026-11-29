import { Controller, Get, INestApplication } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import type { AddressInfo } from 'net'
import { AppConfigController, PublicFeaturesDto } from './app-config.controller'
import { FEATURE_NAMES, FEATURES, readFeature } from './features'
import { FeaturesService } from './features.service'
import { FeatureGuard, RequireFeature } from './require-feature.decorator'

const configWith = (env: Record<string, string>) =>
  ({ get: (key: string) => env[key] }) as unknown as ConfigService

describe('readFeature', () => {
  it('uses the default when unset or blank', () => {
    expect(readFeature({}, 'decks')).toBe(true)
    expect(readFeature({ FEATURE_DECKS: '  ' }, 'decks')).toBe(true)
    expect(readFeature({}, 'mcp')).toBe(false)
  })

  it.each(['false', 'FALSE', '0', 'no', 'off'])('reads %s as off', (value) => {
    expect(readFeature({ FEATURE_DECKS: value }, 'decks')).toBe(false)
  })

  it.each(['true', '1', 'yes', 'On'])('reads %s as on', (value) => {
    expect(readFeature({ MCP_ENABLED: value }, 'mcp')).toBe(true)
  })

  it('refuses anything else', () => {
    expect(() => readFeature({ FEATURE_DECKS: 'flase' }, 'decks')).toThrow(
      'FEATURE_DECKS must be true or false',
    )
  })

  it('gives every flag its own variable', () => {
    const vars = FEATURE_NAMES.map((f) => FEATURES[f].env)
    expect(new Set(vars).size).toBe(vars.length)
  })
})

describe('FeaturesService', () => {
  it('sends only public flags to the browser', () => {
    const service = new FeaturesService(configWith({ FEATURE_DECKS: 'false' }))

    expect(service.publicStates()).toEqual({
      decks: false,
      deckWebSearch: true,
      aiChat: true,
      linkPreviews: true,
      mcp: false,
    })
    expect(service.publicStates()).not.toHaveProperty('examReminders')
  })

  it('has a DTO property for every public flag and no others', () => {
    const publicFlags = FEATURE_NAMES.filter((f) => FEATURES[f].public).sort()
    const dto = new AppConfigController(new FeaturesService(configWith({}))).get().features

    expect(Object.keys(dto).sort()).toEqual(publicFlags)
    // Swagger's metadata, which the generated web client is built from.
    const documented = Reflect.getMetadata(
      'swagger/apiModelPropertiesArray',
      PublicFeaturesDto.prototype,
    )
    expect(documented.map((p: string) => p.slice(1)).sort()).toEqual(publicFlags)
  })
})

@Controller('things')
class ThingsController {
  @Get('on')
  @RequireFeature('aiChat')
  on() {
    return 'ok'
  }

  @Get('off')
  @RequireFeature('decks')
  off() {
    return 'ok'
  }
}

describe('RequireFeature', () => {
  let app: INestApplication
  let base: string

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ThingsController],
      providers: [
        FeatureGuard,
        {
          provide: FeaturesService,
          useValue: new FeaturesService(configWith({ FEATURE_DECKS: 'off' })),
        },
      ],
    }).compile()
    app = module.createNestApplication()
    await app.listen(0)
    base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`
  })
  afterAll(() => app.close())

  it('lets a request through while the feature is on', async () => {
    const res = await fetch(`${base}/things/on`)
    expect(res.status).toBe(200)
  })

  it('answers 503 with what is off', async () => {
    const res = await fetch(`${base}/things/off`)

    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ message: 'Decks are turned off' })
  })
})
