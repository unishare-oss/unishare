import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
  ({ id: 'p1', description, externalUrl: null, files: [] }) as unknown as Parameters<
    typeof PostFiles
  >[0]['post']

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
})

describe('PostFiles preview header', () => {
  it('wraps a long file name in full and keeps the close button', async () => {
    const name = 'CSC345_Neural_Networks_Exam_Notes.pdf'
    // Over the text preview limit, so the preview opens without a download.
    const withFile = {
      ...post('desc'),
      files: [{ id: 'f1', name, mimeType: 'text/plain', size: 10_000_000, downloads: 0 }],
    } as unknown as Parameters<typeof PostFiles>[0]['post']
    render(<PostFiles post={withFile} />)

    await userEvent.click(screen.getByRole('button', { name: `Preview ${name}` }))

    const nameEl = screen.getByRole('heading', { name: /Previewing:/ }).querySelector('[title]')
    expect(nameEl).toHaveClass('break-all', 'min-w-0')
    expect(nameEl).not.toHaveClass('truncate')
    expect(nameEl).toHaveTextContent(name)
    expect(nameEl).toHaveAttribute('title', name)
    expect(screen.getByRole('button', { name: 'Close preview' })).toBeInTheDocument()
  })
})
