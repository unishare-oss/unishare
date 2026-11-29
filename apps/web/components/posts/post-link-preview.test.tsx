import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PostLinkPreview } from '@/components/posts/post-link-preview'

const mocks = vi.hoisted(() => ({
  isAuthenticated: true,
  query: { data: undefined as unknown, isLoading: false },
  options: undefined as undefined | { query: { enabled: boolean } },
  features: { decks: true, deckWebSearch: true, aiChat: true, linkPreviews: true, mcp: false },
}))

vi.mock('@/hooks/use-features', () => ({ useFeatures: () => mocks.features }))

vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ isAuthenticated: mocks.isAuthenticated }),
}))
vi.mock('@/src/lib/api/generated/posts/posts', () => ({
  usePostsControllerGetLinkPreview: (_params: unknown, options: typeof mocks.options) => {
    mocks.options = options
    return mocks.query
  },
}))

const URL_ = 'https://visualgo.net/en/heap'

describe('PostLinkPreview', () => {
  beforeEach(() => {
    mocks.isAuthenticated = true
    mocks.query = { data: undefined, isLoading: false }
    mocks.features = {
      decks: true,
      deckWebSearch: true,
      aiChat: true,
      linkPreviews: true,
      mcp: false,
    }
  })

  it('shows the page title, site and description to a signed-in user', () => {
    mocks.query.data = {
      title: 'Binary Heap',
      siteName: 'VisuAlgo',
      description: 'Visualising data structures',
      images: ['https://visualgo.net/img.png'],
    }
    render(<PostLinkPreview url={URL_} />)

    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', URL_)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveTextContent('VisuAlgo')
    expect(link).toHaveTextContent('Binary Heap')
    expect(link).toHaveTextContent('Visualising data structures')
    expect(link.querySelector('img')).toHaveAttribute('referrerpolicy', 'no-referrer')
  })

  it('gives a guest the plain link and fetches nothing', () => {
    mocks.isAuthenticated = false
    render(<PostLinkPreview url={URL_} />)

    expect(mocks.options?.query.enabled).toBe(false)
    expect(screen.getByRole('link')).toHaveTextContent('visualgo.net')
  })

  it('gives the plain link and fetches nothing when link previews are off', () => {
    mocks.features = { ...mocks.features, linkPreviews: false }
    render(<PostLinkPreview url={URL_} />)

    expect(mocks.options?.query.enabled).toBe(false)
    expect(screen.getByRole('link')).toHaveTextContent('visualgo.net')
  })

  it('shows the plain link, not a cached preview, when link previews are off', () => {
    mocks.features = { ...mocks.features, linkPreviews: false }
    mocks.query.data = { title: 'Visualising data structures', url: URL_ }
    render(<PostLinkPreview url={URL_} />)

    expect(screen.getByRole('link')).toHaveTextContent('visualgo.net')
    expect(screen.queryByText('Visualising data structures')).not.toBeInTheDocument()
  })

  it('falls back to the plain link when the page has no preview', () => {
    mocks.query.data = undefined
    render(<PostLinkPreview url={URL_} />)

    expect(screen.getByRole('link')).toHaveAttribute('href', URL_)
    expect(screen.getByRole('link')).toHaveTextContent('visualgo.net')
  })

  it('shows a placeholder while the preview loads', () => {
    mocks.query.isLoading = true
    const { container } = render(<PostLinkPreview url={URL_} />)

    expect(screen.queryByRole('link')).toBeNull()
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull()
  })
})
