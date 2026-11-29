import { Controller, Get, Header } from '@nestjs/common'
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger'
import { AllowAnonymous } from '@thallesp/nestjs-better-auth'
import { ResponseMessage } from '@/common/decorators/response-message.decorator'
import { FeaturesService } from './features.service'

/** The public feature flags. One property per flag in `features.ts` marked `public`. */
export class PublicFeaturesDto {
  @ApiProperty() decks: boolean
  @ApiProperty() deckWebSearch: boolean
  @ApiProperty() aiChat: boolean
  @ApiProperty() linkPreviews: boolean
  @ApiProperty() mcp: boolean
}

export class AppConfigDto {
  @ApiProperty({ type: PublicFeaturesDto })
  features: PublicFeaturesDto
}

@ApiTags('config')
@Controller('config')
export class AppConfigController {
  constructor(private readonly features: FeaturesService) {}

  /**
   * What the web needs to know about this deployment at runtime. The same web image runs in dev
   * and production, and `NEXT_PUBLIC_*` values are fixed at build time, so per-environment
   * settings come from here instead.
   */
  @Get()
  @AllowAnonymous()
  // Flags only change on a redeploy; a minute of staleness is fine and spares every page load.
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOkResponse({ type: AppConfigDto })
  @ResponseMessage('Config fetched successfully')
  get(): AppConfigDto {
    return { features: this.features.publicStates() as unknown as PublicFeaturesDto }
  }
}
