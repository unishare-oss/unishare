'use client'

import type { ReactNode } from 'react'
import { Presentation } from 'lucide-react'
import { EmptyState } from '@/components/shared/empty-state'
import { useFeatures } from '@/hooks/use-features'

/** Every deck page, or a plain note when this deployment has decks switched off. */
export function DecksGate({ children }: { children: ReactNode }) {
  const { decks } = useFeatures()
  if (decks) return children
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6">
      <EmptyState
        icon={Presentation}
        message="Decks are turned off"
        description="Slide decks aren't available on this site right now."
      />
    </div>
  )
}
