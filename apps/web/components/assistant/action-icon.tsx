import type { LucideIcon } from 'lucide-react'
import { REACTIONS } from '@/lib/constants'

/** The icon for each reaction, the same one the post page shows for it. */
const REACTION_ICONS: Record<string, LucideIcon> = Object.fromEntries(
  REACTIONS.map((reaction) => [reaction.type, reaction.icon]),
)

/**
 * The icon on a confirm button, from the name the server gave it ("reaction:LOVE"). A name this
 * page does not know draws nothing, so the button is words only and a newer server never breaks an
 * older page.
 */
export function ActionIcon({ name }: { name?: string | null }) {
  const [kind, id] = (name ?? '').split(':')
  const Icon = kind === 'reaction' ? REACTION_ICONS[id] : undefined
  return Icon ? <Icon aria-hidden className="size-4" /> : null
}
