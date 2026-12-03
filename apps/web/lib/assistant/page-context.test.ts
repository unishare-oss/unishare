import { describe, expect, it } from 'vitest'
import { pageContextFor } from './page-context'

describe('pageContextFor', () => {
  it('sends the post id from a note page', () => {
    expect(pageContextFor('/posts/abc123')).toEqual({ route: '/posts/abc123', postId: 'abc123' })
  })

  it('sends the course id from a course page', () => {
    expect(pageContextFor('/courses/c1/notes')).toEqual({
      route: '/courses/c1/notes',
      courseId: 'c1',
    })
  })

  it('sends only the route from other pages', () => {
    expect(pageContextFor('/feed')).toEqual({ route: '/feed' })
  })

  it('never sends anything from chat', () => {
    expect(pageContextFor('/chat')).toBeNull()
    expect(pageContextFor('/chat/room-1')).toBeNull()
  })

  it('does not treat the new note page as a post', () => {
    expect(pageContextFor('/posts/new')).toEqual({ route: '/posts/new' })
  })
})
