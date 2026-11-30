import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { PostFiles } from '@/components/post-detail/post-files'

import userEvent from '@testing-library/user-event'
import { useUIStore } from '@/lib/store'
import {
  filesControllerGetDownloadUrl,
  useFilesControllerGetReadingDoc,
} from '@/src/lib/api/generated/files/files'
import type { ReadingStatus } from '@/src/lib/api/generated/unishareAPI.schemas'

vi.mock('@/src/lib/api/generated/files/files', () => ({
  filesControllerGetDownloadUrl: vi.fn(),
  filesControllerRecordDownload: vi.fn(),
  useFilesControllerGetReadingDoc: vi.fn(),
}))
vi.mock('@/components/shared/pdf-viewer/pdf-viewer', () => ({
  PdfViewer: () => <div>Original PDF viewer</div>,
}))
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

describe('PostFiles PDF document view', () => {
  const withPdf = (readingStatus: ReadingStatus, mimeType = 'application/pdf') =>
    ({
      ...post(''),
      files: [{ id: 'f1', name: 'a.pdf', mimeType, size: 10, downloads: 0, readingStatus }],
    }) as Parameters<typeof PostFiles>[0]['post']

  beforeEach(async () => {
    useUIStore.getState().setDocumentView('original')
    await useUIStore.persist.rehydrate()
    vi.mocked(filesControllerGetDownloadUrl).mockResolvedValue({
      status: 200,
      headers: new Headers(),
      data: { url: 'https://files.example/a.pdf' },
    })
    vi.mocked(useFilesControllerGetReadingDoc).mockReturnValue({ isPending: true } as never)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new Blob())),
    )
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = () => 'blob:original'
        static revokeObjectURL = () => {}
      },
    )
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    useUIStore.persist.clearStorage()
  })

  it('defaults to Original and reads the document only after the Reading view tab is chosen', async () => {
    const user = userEvent.setup()
    render(<PostFiles post={withPdf('READY')} />)
    await user.click(screen.getByRole('button', { name: 'Preview a.pdf' }))

    expect(await screen.findByText('Original PDF viewer')).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Original' })).toHaveAttribute('aria-selected', 'true')
    expect(useFilesControllerGetReadingDoc).not.toHaveBeenCalled()

    await user.click(screen.getByRole('tab', { name: 'Reading view' }))
    expect(screen.getByRole('status')).toHaveTextContent('Loading Reading view')
    expect(screen.queryByText('Original PDF viewer')).not.toBeInTheDocument()
    expect(useFilesControllerGetReadingDoc).toHaveBeenCalledWith('p1', 'f1', {
      query: { select: expect.any(Function) },
    })
    expect(useUIStore.getState().documentView).toBe('reading')

    await user.click(screen.getByRole('tab', { name: 'Original' }))
    expect(await screen.findByText('Original PDF viewer')).toBeVisible()
    expect(filesControllerGetDownloadUrl).toHaveBeenCalledTimes(1)
  })

  it('opens a ready Word file in Reading view with no switch and no Original', async () => {
    const user = userEvent.setup()
    render(
      <PostFiles
        post={withPdf(
          'READY',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Preview a.pdf' }))

    expect(screen.getByRole('status')).toHaveTextContent('Loading Reading view')
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(useFilesControllerGetReadingDoc).toHaveBeenCalledWith('p1', 'f1', {
      query: { select: expect.any(Function) },
    })
  })

  it('offers no preview for a Word file without a Reading view', () => {
    render(
      <PostFiles
        post={withPdf(
          'NOT_BUILT',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )}
      />,
    )

    expect(screen.queryByRole('button', { name: 'Preview a.pdf' })).not.toBeInTheDocument()
  })

  it('opens a ready PDF directly in the remembered Reading view', async () => {
    useUIStore.getState().setDocumentView('reading')
    render(<PostFiles post={withPdf('READY')} />)
    await userEvent.click(screen.getByRole('button', { name: 'Preview a.pdf' }))

    expect(screen.getByRole('tab', { name: 'Reading view' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getByRole('status')).toHaveTextContent('Loading Reading view')
    expect(filesControllerGetDownloadUrl).not.toHaveBeenCalled()
  })

  it('keeps Original selected until the persisted preference has hydrated', async () => {
    useUIStore.getState().setDocumentView('reading')
    const storage = useUIStore.persist.getOptions().storage!
    let finishHydrating!: () => void
    const waiting = new Promise<void>((resolve) => {
      finishHydrating = resolve
    })
    useUIStore.persist.setOptions({
      storage: {
        ...storage,
        getItem: async (name) => {
          await waiting
          return storage.getItem(name)
        },
      },
    })

    const hydration = useUIStore.persist.rehydrate()
    try {
      render(<PostFiles post={withPdf('READY')} />)
      await userEvent.click(screen.getByRole('button', { name: 'Preview a.pdf' }))

      expect(screen.getByRole('tab', { name: 'Original' })).toHaveAttribute('aria-selected', 'true')
      expect(useFilesControllerGetReadingDoc).not.toHaveBeenCalled()

      await act(async () => {
        finishHydrating()
        await hydration
      })
      expect(screen.getByRole('tab', { name: 'Reading view' })).toHaveAttribute(
        'aria-selected',
        'true',
      )
      expect(screen.getByRole('status')).toHaveTextContent('Loading Reading view')
    } finally {
      finishHydrating()
      await hydration
      useUIStore.persist.setOptions({ storage })
    }
  })

  it.each([
    ['SCANNED', 'No text to show in Reading view'],
    ['TOO_LONG', 'Too long for Reading view'],
  ] as const)(
    'disables Reading view for %s PDFs even with a saved Reading view preference',
    async (status, message) => {
      useUIStore.getState().setDocumentView('reading')
      render(<PostFiles post={withPdf(status)} />)
      await userEvent.click(screen.getByRole('button', { name: 'Preview a.pdf' }))

      expect(screen.getByRole('tab', { name: 'Reading view' })).toBeDisabled()
      expect(screen.getByRole('tablist')).toHaveAccessibleDescription(message)
      expect(screen.getByText(message, { exact: true })).toBeVisible()
      expect(await screen.findByText('Original PDF viewer')).toBeVisible()
      expect(useFilesControllerGetReadingDoc).not.toHaveBeenCalled()
    },
  )

  it.each(['NOT_BUILT', 'FAILED'] as const)('hides the switch for %s PDFs', async (status) => {
    render(<PostFiles post={withPdf(status)} />)
    await userEvent.click(screen.getByRole('button', { name: 'Preview a.pdf' }))

    expect(await screen.findByText('Original PDF viewer')).toBeVisible()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })

  it('hides the switch for non-PDF previews', async () => {
    render(<PostFiles post={withPdf('READY', 'image/png')} />)
    await userEvent.click(screen.getByRole('button', { name: 'Preview a.pdf' }))

    expect(await screen.findByRole('img', { name: 'a.pdf' })).toBeVisible()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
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
