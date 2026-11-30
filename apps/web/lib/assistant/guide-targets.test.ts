import { afterEach, describe, expect, it } from 'vitest'
import { findGuideElement, GUIDE_TARGETS } from './guide-targets'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('findGuideElement', () => {
  it('finds the Share a note button', () => {
    document.body.innerHTML = '<a href="/posts/new" aria-label="Share a note">Share a note</a>'

    expect(findGuideElement('share_note')?.textContent).toBe('Share a note')
  })

  it('finds the courses link whatever department it opens', () => {
    document.body.innerHTML = '<a href="/courses?department=d1">Courses</a>'

    expect(findGuideElement('courses')?.textContent).toBe('Courses')
  })

  it('finds the feed search box', () => {
    document.body.innerHTML = '<input placeholder="Search posts or #tags" />'

    expect(findGuideElement('search_posts')?.tagName).toBe('INPUT')
  })

  it('answers null when the control is not on this page', () => {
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
