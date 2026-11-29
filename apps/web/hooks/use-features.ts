'use client'

import { useAppConfigControllerGet } from '@/src/lib/api/generated/config/config'
import type { PublicFeaturesDto } from '@/src/lib/api/generated/unishareAPI.schemas'

export type Features = PublicFeaturesDto

/**
 * Until the config arrives, and if it cannot be fetched, everything is on. That is how the site
 * behaved before flags existed, and the API still refuses a switched-off feature with a 503, so
 * the worst case is a moment where a disabled feature is visible, not one where a working one is
 * missing.
 */
const ASSUMED: Features = {
  decks: true,
  deckWebSearch: true,
  aiChat: true,
  linkPreviews: true,
  mcp: false,
}

/** Which features this deployment has switched on, from `GET /api/config`. */
export function useFeatures(): Features {
  const { data } = useAppConfigControllerGet({
    query: {
      select: (response) => response.data.features,
      // Flags change with a redeploy, so one fetch per visit is plenty.
      staleTime: Infinity,
      retry: false,
    },
  })
  return data ?? ASSUMED
}
