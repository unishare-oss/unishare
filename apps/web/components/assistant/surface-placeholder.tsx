'use client'

import { useWaitingStage } from '@/components/ai/ai-message'
import { Skeleton } from '@/components/ui/skeleton'
import type { SurfaceKind } from '@/src/lib/api/assistant-stream'

const WORDS: Partial<Record<SurfaceKind, string>> = {
  practice_quiz: 'Writing practice questions…',
  flashcards: 'Making flashcards…',
}

const LONGER = 'Taking longer than usual. Still working…'

/**
 * A place for what Noto is making, shown from the moment its function starts until the quiz or
 * the cards are drawn. Writing them is a model call and can take a while; an empty gap under the
 * reply reads as stuck, a card-shaped placeholder reads as work in progress. After a long wait it
 * says so, as the thinking dots do.
 */
export function SurfacePlaceholder({ kind }: { kind: SurfaceKind }) {
  const stage = useWaitingStage()
  const words = WORDS[kind] ?? 'Working…'
  return (
    <div
      data-testid="surface-placeholder"
      role="status"
      aria-live="polite"
      aria-label={stage === 2 ? LONGER : words}
      className="mt-1 grid gap-2 rounded-xl border border-border bg-surface p-4"
    >
      <p className="text-[13px] text-muted-foreground">{stage === 2 ? LONGER : words}</p>
      <div className="grid gap-2" aria-hidden>
        <Skeleton className="h-4 w-3/4 motion-reduce:animate-none" />
        <Skeleton className="h-4 w-1/2 motion-reduce:animate-none" />
        <Skeleton className="h-9 w-full motion-reduce:animate-none" />
      </div>
    </div>
  )
}
