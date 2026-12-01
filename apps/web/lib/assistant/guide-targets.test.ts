import { afterEach, describe, expect, it } from 'vitest'
import { findGuideElement, GUIDE_TARGETS, guideControl } from './guide-targets'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('findGuideElement', () => {
  it('finds the Share a note button', () => {
    document.body.innerHTML = '<a href="/posts/new" aria-label="Share a note">Share a note</a>'

    expect(findGuideElement('share_note')?.textContent).toBe('Share a note')
  })

  it('finds the Courses nav item, not a link to one course that comes before it', () => {
    document.body.innerHTML =
      '<a href="/courses/c1">CSC102</a><a data-nav-item="courses" href="/departments/d1">Courses</a>'

    expect(findGuideElement('courses')?.textContent).toBe('Courses')
  })

  // An exam chip, a logo or a card can link to the same page as a nav item and come first.
  it.each([
    ['today', '/feed'],
    ['saved', '/saved'],
    ['calendar', '/calendar'],
    ['boards', '/boards'],
    ['chat', '/chat'],
    ['notifications', '/notifications'],
    ['profile', '/profile'],
  ])('finds the %s nav item, not another link to %s that comes before it', (target, href) => {
    document.body.innerHTML = `<a href="${href}">Other link</a><a data-nav-item="${target}" href="${href}">Nav item</a>`

    expect(findGuideElement(target)?.textContent).toBe('Nav item')
  })

  it('answers null when a page only has other links to the page, not its nav item', () => {
    document.body.innerHTML = '<a href="/calendar">CSC102 Midterm · in 3 days</a>'

    expect(findGuideElement('calendar')).toBeNull()
    // The reply's button still opens it.
    expect(guideControl('calendar')?.href).toBe('/calendar')
  })

  it('opens Courses where the page’s own Courses link goes, or the department list', () => {
    document.body.innerHTML = '<a data-nav-item="courses" href="/departments/d1">Courses</a>'
    expect(guideControl('courses')?.href).toBe('/departments/d1')

    document.body.innerHTML = ''
    expect(guideControl('courses')?.href).toBe('/departments')
  })

  it('finds the feed search box', () => {
    document.body.innerHTML = '<input placeholder="Search posts or #tags" />'

    expect(findGuideElement('search_posts')?.tagName).toBe('INPUT')
  })

  it('answers null when the control is not on this page', () => {
    expect(findGuideElement('calendar')).toBeNull()
  })

  it('never points at a link inside Noto itself, only at the page', () => {
    document.body.innerHTML = '<aside data-noto><a href="/calendar">Open Calendar</a></aside>'

    expect(findGuideElement('calendar')).toBeNull()
  })

  it('answers null when the only match is hidden, like the sidebar on a phone', () => {
    document.body.innerHTML = '<nav style="display:none"><a href="/calendar">Calendar</a></nav>'
    const link = document.querySelector('a')!
    link.checkVisibility = () => false

    expect(findGuideElement('calendar')).toBeNull()
  })

  // Safari before 17.4 has no checkVisibility: a zero-size box means hidden, and with nothing
  // shown the answer is null, not the first match.
  it('answers null in a browser without checkVisibility when every match has no size', () => {
    document.body.innerHTML = '<nav><a data-nav-item="calendar" href="/calendar">Calendar</a></nav>'
    const link = document.querySelector('a')!
    link.checkVisibility = undefined as never
    link.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0)

    expect(findGuideElement('calendar')).toBeNull()
  })

  it('finds a sized match in a browser without checkVisibility', () => {
    document.body.innerHTML = '<a data-nav-item="calendar" href="/calendar">Calendar</a>'
    const link = document.querySelector('a')!
    link.checkVisibility = undefined as never
    link.getBoundingClientRect = () => new DOMRect(0, 0, 200, 40)

    expect(findGuideElement('calendar')).toBe(link)
  })

  it('opens the feed for Search when this page has no search box, and uses the box when it has', () => {
    document.body.innerHTML = ''
    expect(guideControl('search_posts')?.href).toBe('/feed')

    document.body.innerHTML = '<input placeholder="Search posts or #tags" />'
    expect(guideControl('search_posts')?.href).toBeNull()
  })

  it('answers null for a target it does not know', () => {
    document.body.innerHTML = '<a href="/posts/new">Share a note</a>'

    expect(findGuideElement('delete_account')).toBeNull()
  })

  it('knows every target the API can send', () => {
    expect(GUIDE_TARGETS).toEqual([
      'share_note',
      'search_posts',
      'today',
      'courses',
      'saved',
      'calendar',
      'boards',
      'chat',
      'notifications',
      'profile',
    ])
  })
})
