import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { FEATURE_NAMES, FEATURES, readFeature, type Feature, type FeatureStates } from './features'

/**
 * Where flag values come from. Environment variables today; a database table with an admin page,
 * or an OpenFeature provider, can implement this later without touching the code that checks flags.
 */
export interface FeatureSource {
  isEnabled(feature: Feature): boolean
}

/** Flags from the environment, read once at startup (they change with a redeploy). */
export class EnvFeatureSource implements FeatureSource {
  private readonly states: FeatureStates

  constructor(env: Record<string, string | undefined>) {
    this.states = Object.fromEntries(
      FEATURE_NAMES.map((feature) => [feature, readFeature(env, feature)]),
    ) as FeatureStates
  }

  isEnabled(feature: Feature): boolean {
    return this.states[feature]
  }
}

@Injectable()
export class FeaturesService {
  private readonly source: FeatureSource

  constructor(config: ConfigService) {
    const env = Object.fromEntries(
      FEATURE_NAMES.map((feature) => [
        FEATURES[feature].env,
        config.get<string>(FEATURES[feature].env),
      ]),
    )
    this.source = new EnvFeatureSource(env)
  }

  isEnabled(feature: Feature): boolean {
    return this.source.isEnabled(feature)
  }

  /** The flags the browser may know about, for `GET /api/config`. */
  publicStates(): Partial<FeatureStates> {
    return Object.fromEntries(
      FEATURE_NAMES.filter((feature) => FEATURES[feature].public).map((feature) => [
        feature,
        this.isEnabled(feature),
      ]),
    )
  }
}
