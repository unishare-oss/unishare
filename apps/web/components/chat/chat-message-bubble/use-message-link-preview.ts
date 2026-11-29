'use client'

import { useFeatures } from '@/hooks/use-features'
import { useChatControllerGetLinkPreview } from '@/src/lib/api/generated/chat/chat'
import type { LinkPreviewResponseDto } from '@/src/lib/api/generated/unishareAPI.schemas'

/**
 * The preview card for the first link in a chat message, or none.
 *
 * None while link previews are switched off, including a preview already cached from before the
 * flag arrived: a disabled query still returns what it holds.
 */
export function useMessageLinkPreview(url: string | null | undefined) {
  const { linkPreviews } = useFeatures()
  const { data, isLoading } = useChatControllerGetLinkPreview(
    { url: url ?? '' },
    { query: { enabled: !!url && linkPreviews, staleTime: 1000 * 60 * 60, retry: false } },
  )
  const preview = linkPreviews ? ((data?.data as LinkPreviewResponseDto) ?? null) : null
  return { preview, isLoading: linkPreviews && isLoading }
}
