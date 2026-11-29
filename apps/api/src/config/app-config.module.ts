import { Global, Module } from '@nestjs/common'
import { AppConfigController } from './app-config.controller'
import { FeatureGuard } from './require-feature.decorator'
import { FeaturesService } from './features.service'

/** Global, so any module can check a flag or use `@RequireFeature` without importing this. */
@Global()
@Module({
  controllers: [AppConfigController],
  providers: [FeaturesService, FeatureGuard],
  exports: [FeaturesService, FeatureGuard],
})
export class AppConfigModule {}
