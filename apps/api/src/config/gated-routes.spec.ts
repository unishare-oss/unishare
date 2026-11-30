import { ChatController } from '@/modules/chat/chat.controller'
import { DecksController } from '@/modules/decks/decks.controller'
import { PostsController } from '@/modules/posts/posts.controller'
import type { Feature } from './features'

const flagOf = (target: object) =>
  Reflect.getMetadata('requiredFeature', target) as Feature | undefined

/** Each switch has to sit on the routes it is meant to close, or turning it off does nothing. */
describe('routes behind a feature flag', () => {
  it('closes every deck route', () => {
    expect(flagOf(DecksController)).toBe('decks')
  })

  it.each(['aiChat', 'aiChatSuggestions', 'aiChatQuiz', 'aiChatStream'] as const)(
    'closes PostsController.%s with AI chat',
    (route) => {
      expect(flagOf(PostsController.prototype[route])).toBe('aiChat')
    },
  )

  it('closes both link preview routes with link previews', () => {
    expect(flagOf(PostsController.prototype.getLinkPreview)).toBe('linkPreviews')
    expect(flagOf(ChatController.prototype.getLinkPreview)).toBe('linkPreviews')
  })

  it('leaves the rest of posts open', () => {
    expect(flagOf(PostsController)).toBeUndefined()
    expect(flagOf(PostsController.prototype.getAiIndexStatus)).toBeUndefined()
  })
})
