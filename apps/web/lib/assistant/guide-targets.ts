/**
 * The controls Noto can point at (US-44) and where to find each on screen. Keep the names in step
 * with GUIDE_TARGETS in apps/api/src/modules/agent-tools/ui-tools.ts.
 *
 * Selectors use what the page already has (links by href, the search box by placeholder), so the
 * desktop sidebar and the phone tab bar both match without extra attributes.
 */
const SELECTORS = {
  share_note: 'a[href="/posts/new"]',
  search_posts: 'input[placeholder="Search posts or #tags"]',
  today: 'a[href="/feed"]',
  courses: 'a[href^="/courses"]',
  saved: 'a[href="/saved"]',
  calendar: 'a[href="/calendar"]',
  boards: 'a[href="/boards"]',
  chat: 'a[href="/chat"]',
  notifications: 'a[href="/notifications"]',
  profile: 'a[href="/profile"]',
} as const

export type GuideTarget = keyof typeof SELECTORS

export const GUIDE_TARGETS = Object.keys(SELECTORS) as GuideTarget[]

const isTarget = (name: string): name is GuideTarget => name in SELECTORS

/**
 * The element for a target, preferring one that is on screen: the sidebar and the phone tab bar
 * both have a Calendar link, and only one of them shows at a time. Null when the page has none.
 */
export function findGuideElement(target: string): HTMLElement | null {
  if (!isTarget(target)) return null
  const matches = Array.from(document.querySelectorAll<HTMLElement>(SELECTORS[target]))
  const shown = matches.find((el) => {
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  })
  return shown ?? matches[0] ?? null
}
