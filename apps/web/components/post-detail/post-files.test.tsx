import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { PostFiles } from '@/components/post-detail/post-files'

vi.mock('@/src/lib/api/generated/files/files', () => ({
  filesControllerGetDownloadUrl: vi.fn(),
  filesControllerRecordDownload: vi.fn(),
}))
vi.mock('@/components/shared/pdf-viewer/pdf-viewer', () => ({ PdfViewer: () => null }))
// A stand-in that is not a link, so the link counts below are about the description alone.
vi.mock('@/components/posts/post-link-preview', () => ({
  PostLinkPreview: ({ url }: { url: string }) => <div data-testid="link-preview">{url}</div>,
}))

const post = (description: string) =>
  ({
    id: 'p1',
    description,
    externalUrl: null,
    files: [],
    linkCopies: [],
    isOwner: false,
  }) as unknown as Parameters<typeof PostFiles>[0]['post']

describe('PostFiles description', () => {
  it('turns bare URLs into links', () => {
    render(<PostFiles post={post('See https://example.com/a?b=1 for more.')} />)
    expect(screen.getByRole('link', { name: 'https://example.com/a?b=1' })).toHaveAttribute(
      'href',
      'https://example.com/a?b=1',
    )
  })

  it('keeps existing markdown links intact', () => {
    render(<PostFiles post={post('Read [the docs](https://example.com/docs) first.')} />)
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'the docs' })).toHaveAttribute(
      'href',
      'https://example.com/docs',
    )
  })

  it('previews the first link only', () => {
    render(<PostFiles post={post('First https://a.test/one then https://b.test/two')} />)

    expect(screen.getAllByTestId('link-preview')).toHaveLength(1)
    expect(screen.getByTestId('link-preview')).toHaveTextContent('https://a.test/one')
  })

  it('shows no preview for a description without a link', () => {
    render(<PostFiles post={post('Just notes.')} />)

    expect(screen.queryByTestId('link-preview')).toBeNull()
  })

  it('styles markdown headings like the demo paper headings', () => {
    render(<PostFiles post={post('## Collisions')} />)
    const heading = screen.getByRole('heading', { name: 'Collisions' })
    expect(heading.parentElement?.className).toContain('text-ink')
  })
})

describe('PostFiles attachments', () => {
  it('lets only the owner remove a copied attachment and keeps the source link visible', () => {
    const url = 'https://example.com/a.pdf'
    const copiedPost = {
      ...post(''),
      externalUrl: url,
      files: [
        {
          id: 'f1',
          name: 'a.pdf',
          mimeType: 'application/pdf',
          size: 10,
          downloads: 0,
          copiedFromUrl: url,
        },
      ],
    } as unknown as Parameters<typeof PostFiles>[0]['post']
    const onRemoveCopy = vi.fn()
    const { rerender } = render(<PostFiles post={copiedPost} onRemoveCopy={onRemoveCopy} />)
    expect(screen.queryByRole('button', { name: 'Remove copy of a.pdf' })).toBeNull()

    rerender(<PostFiles post={{ ...copiedPost, isOwner: true }} onRemoveCopy={onRemoveCopy} />)
    fireEvent.click(screen.getByRole('button', { name: 'Remove copy of a.pdf' }))
    expect(onRemoveCopy).toHaveBeenCalledWith('f1')

    rerender(
      <PostFiles post={{ ...copiedPost, isOwner: true, files: [] }} onRemoveCopy={onRemoveCopy} />,
    )
    expect(screen.queryByText('Attachments')).toBeNull()
    expect(screen.getByRole('link', { name: 'External Link' })).toHaveAttribute('href', url)
  })

  it('hides the attachments block when there are no files', () => {
    render(<PostFiles post={post('desc')} />)
    expect(screen.queryByText('Attachments')).not.toBeInTheDocument()
  })

  it('lists attachments when there are files', () => {
    const withFile = {
      ...post('desc'),
      files: [{ id: 'f1', name: 'a.pdf', mimeType: 'application/pdf', size: 10, downloads: 0 }],
    } as unknown as Parameters<typeof PostFiles>[0]['post']
    render(<PostFiles post={withFile} />)
    expect(screen.getByText('Attachments')).toBeInTheDocument()
  })

  it('shows a calm status while any link copy is queued', () => {
    render(
      <PostFiles
        post={
          {
            ...post('desc'),
            linkCopies: [
              {
                id: 'c1',
                url: 'https://files.example/a.pdf',
                status: 'QUEUED',
                createdAt: '2026-11-03T00:00:00Z',
              },
            ],
          } as never
        }
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Copying file from link…')
  })

  it('shows the copied-from date under a copied file', () => {
    const withFile = {
      ...post('desc'),
      files: [
        {
          id: 'f1',
          name: 'a.pdf',
          mimeType: 'application/pdf',
          size: 10,
          downloads: 0,
          copiedFromUrl: 'https://files.example/a.pdf',
          copiedAt: '2026-11-03T12:00:00.000Z',
        },
      ],
    } as unknown as Parameters<typeof PostFiles>[0]['post']
    render(<PostFiles post={withFile} />)
    expect(screen.getByText('a.pdf').parentElement).toHaveTextContent(
      'Copied from the link on Nov 3, 2026',
    )
  })

  it.each([
    ['blocked', 'This link can’t be copied'],
    ['unreachable', 'The site didn’t respond'],
    ['timeout', 'The site didn’t respond'],
    ['too_large', 'Over 25 MB'],
    ['wrong_type', 'Not a file we can copy'],
    ['not_a_file', 'Not a file we can copy'],
    ['needs_sign_in', 'This link needs sign-in'],
    ['couldnt_export', 'Couldn’t export this file'],
    ['daily_limit', 'Daily limit reached'],
  ])('shows the %s failure reason only to the poster', (reason, message) => {
    const failedPost = (isOwner: boolean) =>
      ({
        ...post('desc'),
        isOwner,
        linkCopies: [
          {
            id: 'c1',
            url: 'https://files.example/a.pdf',
            status: 'FAILED',
            reason,
            createdAt: '2026-11-03T00:00:00Z',
          },
        ],
      }) as never

    const { unmount } = render(<PostFiles post={failedPost(false)} />)
    expect(screen.getByRole('link', { name: 'https://files.example/a.pdf' })).toHaveAttribute(
      'href',
      'https://files.example/a.pdf',
    )
    expect(screen.queryByText(message)).not.toBeInTheDocument()
    unmount()

    render(<PostFiles post={failedPost(true)} />)
    expect(screen.getByText(message)).toBeInTheDocument()
  })
})
