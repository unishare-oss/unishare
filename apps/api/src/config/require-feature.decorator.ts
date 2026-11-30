import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  SetMetadata,
  UseGuards,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Feature } from './features'
import { FeaturesService } from './features.service'

const REQUIRED_FEATURE = 'requiredFeature'

const FEATURE_LABELS: Record<Feature, string> = {
  decks: 'Decks are',
  deckWebSearch: 'Web search for decks is',
  aiChat: 'AI chat is',
  linkPreviews: 'Link previews are',
  examReminders: 'Exam reminders are',
  assistantWebSearch: 'Web search for Noto is',
  mcp: 'MCP is',
}

@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly features: FeaturesService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const feature = this.reflector.getAllAndOverride<Feature | undefined>(REQUIRED_FEATURE, [
      context.getHandler(),
      context.getClass(),
    ])
    if (!feature || this.features.isEnabled(feature)) return true
    // 503 rather than 404: the route exists, it is switched off. The web already reads a 503 from
    // the AI routes as "busy or switched off".
    throw new ServiceUnavailableException(`${FEATURE_LABELS[feature]} turned off`)
  }
}

/**
 * Answers 503 when the feature is switched off. On a controller or on single routes.
 *
 * Not added to the OpenAPI responses: the generated client would then type every response of
 * these routes as `Entity | void`. A 503 reaches callers as a thrown ApiError, like any other.
 */
export const RequireFeature = (feature: Feature) =>
  applyDecorators(SetMetadata(REQUIRED_FEATURE, feature), UseGuards(FeatureGuard))
