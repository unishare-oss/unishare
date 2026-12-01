/** The page a question was asked from. Mirrors `PageContextDto` in the API. */
export interface PageContext {
  route: string
  postId?: string
  courseId?: string
}

/**
 * What Noto is told about the page the student is on: the route, plus the post or course id when
 * the route names one. Only ids go to the server, which still checks access when a tool reads them.
 *
 * Chat is end-to-end encrypted, so nothing from a chat page is ever sent, not even the route.
 */
export function pageContextFor(pathname: string): PageContext | null {
  if (pathname === '/chat' || pathname.startsWith('/chat/')) return null

  const [, section, id] = pathname.split('/')
  if (section === 'posts' && id && id !== 'new') return { route: pathname, postId: id }
  if (section === 'courses' && id) return { route: pathname, courseId: id }
  return { route: pathname }
}
