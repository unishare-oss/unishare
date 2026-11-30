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
