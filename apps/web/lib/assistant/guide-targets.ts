/**
 * The controls Noto can point at (US-44) and where to find each on screen. Keep the names in step
 * with GUIDE_TARGETS in apps/api/src/modules/agent-tools/ui-tools.ts.
 *
 * Selectors use what the page already has (links by href, the search box by placeholder), so the
 * desktop sidebar and the phone tab bar both match. Courses is the exception: its link depends on
 * the student's department, so both navs mark it with data-nav-item="courses".
 */
const SELECTORS = {
  share_note: 'a[href="/posts/new"]',
  search_posts: 'input[placeholder="Search posts or #tags"]',
  today: 'a[href="/feed"]',
  // The nav item, marked by the sidebar and the phone tab bar: a course's own link also
  // starts with /courses, and the nav link goes to the student's department.
  courses: 'a[data-nav-item="courses"]',
  saved: 'a[href="/saved"]',
  calendar: 'a[href="/calendar"]',
  boards: 'a[href="/boards"]',
  chat: 'a[href="/chat"]',
  notifications: 'a[href="/notifications"]',
  profile: 'a[href="/profile"]',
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

/** A control's name and, when it is a link, where it goes. Null for an unknown target. */
export function guideControl(target: string) {
  if (!isTarget(target)) return null
  // Courses goes where the page's own Courses link goes (the student's department), or to the
  // department list when the page has none.
  const href =
    target === 'courses'
      ? (findGuideElement('courses')?.getAttribute('href') ?? '/departments')
      : (HREFS[target] ?? null)
  return { target, label: GUIDE_LABELS[target], href }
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
  // A hidden control (the desktop sidebar on a phone) can't be pointed at. Browsers answer
  // checkVisibility; where it is missing, size tells, and a page with no layout at all (tests)
  // takes the first match.
  const shown = (el: HTMLElement) => {
    if (typeof el.checkVisibility === 'function') return el.checkVisibility()
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  }
  const visible = matches.filter(shown)
  if (visible.length > 0) return visible[0]
  return matches.some((el) => typeof el.checkVisibility === 'function')
    ? null
    : (matches[0] ?? null)
}
