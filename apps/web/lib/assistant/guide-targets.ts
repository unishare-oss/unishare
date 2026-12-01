/**
 * The controls Noto can point at (US-44) and where to find each on screen. Keep the names in step
 * with GUIDE_TARGETS in apps/api/src/modules/agent-tools/ui-tools.ts.
 *
 * Nav items are found by the data-nav-item mark the sidebar and the phone nav put on their links,
 * not by address: an exam chip, the logo or a card can link to the same page and come first. A
 * page with no nav item for a target (Calendar on a phone) has nothing to point at. The other two
 * use what the page already has: the Share a note link and the search box's placeholder.
 */
const navItem = (name: string) => `a[data-nav-item="${name}"]`

const SELECTORS = {
  share_note: 'a[href="/posts/new"]',
  search_posts: 'input[placeholder="Search posts or #tags"]',
  today: navItem('today'),
  courses: navItem('courses'),
  saved: navItem('saved'),
  calendar: navItem('calendar'),
  boards: navItem('boards'),
  chat: navItem('chat'),
  notifications: navItem('notifications'),
  profile: navItem('profile'),
} as const

export type GuideTarget = keyof typeof SELECTORS

const isTarget = (name: string): name is GuideTarget => name in SELECTORS

/** The control's name as the page shows it, for the drawer's "Show me" button. */
export const GUIDE_LABELS: Record<GuideTarget, string> = {
  share_note: 'Share a note',
  search_posts: 'Search',
  today: 'Today',
  courses: 'Courses',
  saved: 'Saved',
  calendar: 'Calendar',
  boards: 'Boards',
  chat: 'Chat',
  notifications: 'Notifications',
  profile: 'Profile',
}

/** Where each control leads. The search box leads nowhere: it is used where it is. */
const HREFS: Partial<Record<GuideTarget, string>> = {
  share_note: '/posts/new',
  today: '/feed',
  saved: '/saved',
  calendar: '/calendar',
  boards: '/boards',
  chat: '/chat',
  notifications: '/notifications',
  profile: '/profile',
}

/** Where a control's "Open" button goes, or null when it is used where it is (the search box). */
function hrefFor(target: GuideTarget): string | null {
  switch (target) {
    // Where the page's own Courses link goes (the student's department), or the department list.
    case 'courses':
      return findGuideElement('courses')?.getAttribute('href') ?? '/departments'
    // Used where it is; on a page without the box, the feed has it.
    case 'search_posts':
      return findGuideElement('search_posts') ? null : '/feed'
    default:
      return HREFS[target] ?? null
  }
}

/** A control's name and, when it is a link, where it goes. Null for an unknown target. */
export function guideControl(target: string) {
  if (!isTarget(target)) return null
  return { target, label: GUIDE_LABELS[target], href: hrefFor(target) }
}

export const GUIDE_TARGETS = Object.keys(SELECTORS) as GuideTarget[]

/**
 * The element for a target that is on screen: the sidebar and the phone tab bar both have a
 * Calendar link, and only one of them shows at a time. Null when none is shown.
 */
export function findGuideElement(target: string): HTMLElement | null {
  if (!isTarget(target)) return null
  // Noto's own replies link to these pages too; only the page's controls count.
  const matches = Array.from(document.querySelectorAll<HTMLElement>(SELECTORS[target])).filter(
    (el) => !el.closest('[data-noto]'),
  )
  // A hidden control (the desktop sidebar on a phone) can't be pointed at. checkVisibility says;
  // where a browser lacks it (Safari before 17.4), a box with no size is hidden.
  const shown = (el: HTMLElement) => {
    if (typeof el.checkVisibility === 'function') return el.checkVisibility()
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  }
  return matches.find(shown) ?? null
}
