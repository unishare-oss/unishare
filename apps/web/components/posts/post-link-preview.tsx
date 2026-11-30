'use client'

import { ExternalLink } from 'lucide-react'
import { useAuth } from '@/contexts/auth-context'
import { useFeatures } from '@/hooks/use-features'
import { linkHost } from '@/lib/posts/first-link'
import { cn } from '@/lib/utils'
import { usePostsControllerGetLinkPreview } from '@/src/lib/api/generated/posts/posts'

/**
 * A card for a link in a post: the page's image, site, title and description, or just the link
 * when no preview can be had.
 *
 * Guests see the plain link and never cause a fetch, because each preview is a server-side
 * request. A page that cannot be previewed, or a failed fetch, also falls back to the plain link,
 * so the link itself is always there.
 *
 * `compact` is the feed size: a thumbnail beside the text. Without it the image spans the card.
 * The card is a real link opening in a new tab; `rel` keeps the other page from reaching back into
 * this one through `window.opener`.
 */
export function PostLinkPreview({ url, compact = false }: { url: string; compact?: boolean }) {
  const { isAuthenticated } = useAuth()
  const { linkPreviews } = useFeatures()
  // Switched off, a link stays a plain link, the same as for a guest.
  const canPreview = isAuthenticated && linkPreviews
  const { data: fetched, isLoading } = usePostsControllerGetLinkPreview(
    { url },
    {
      query: {
        enabled: canPreview,
        select: (response) => response.data,
        // A page's title and image change rarely, and each fetch is a server-side request.
        staleTime: 60 * 60 * 1000,
        retry: false,
      },
    },
  )

  // A disabled query still returns what it cached while the flag was assumed on.
  const preview = canPreview ? fetched : undefined
  const host = linkHost(url)
  const image = preview?.images?.[0] ?? preview?.image ?? null
  const title = preview?.title?.trim()

  if (canPreview && isLoading) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          'animate-pulse rounded-(--r-s) border border-line bg-surface-2 motion-reduce:animate-none',
          compact ? 'h-[72px]' : 'h-[120px]',
        )}
      />
    )
  }

  if (!title) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="relative z-10 flex min-w-0 items-center gap-2.5 rounded-(--r-s) bg-surface-2 px-3 py-2.5 text-[13px] text-muted-foreground hover:text-foreground"
      >
        <ExternalLink aria-hidden="true" className="size-4 shrink-0 text-sky" />
        <span className="truncate">{host}</span>
      </a>
    )
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'relative z-10 flex min-w-0 overflow-hidden rounded-(--r-s) border border-line bg-surface transition-[border-color] duration-200 hover:border-edge',
        compact ? 'flex-row' : 'flex-col',
      )}
    >
      {image && (
        // A remote image of unknown size, so a plain img: next/image would need every host listed.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className={cn(
            'shrink-0 bg-surface-2 object-cover',
            compact ? 'size-[72px]' : 'aspect-[1200/630] w-full',
          )}
        />
      )}
      <span className="grid min-w-0 content-center gap-0.5 px-3 py-2">
        <span className="truncate text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          {preview?.siteName?.trim() || host}
        </span>
        <span className="line-clamp-1 text-sm font-semibold text-foreground">{title}</span>
        {preview?.description && (
          <span className="line-clamp-2 text-[12.5px] leading-snug text-muted-foreground">
            {preview.description}
          </span>
        )}
      </span>
    </a>
  )
}
