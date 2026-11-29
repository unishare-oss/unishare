import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useFilesControllerGetReadingDoc } from '@/src/lib/api/generated/files/files'
import type { ReadingDocEntity } from '@/src/lib/api/generated/unishareAPI.schemas'
import { ReadingView } from './reading-view'

vi.mock('@/src/lib/api/generated/files/files', () => ({
  useFilesControllerGetReadingDoc: vi.fn(),
}))

const useReadingDoc = vi.mocked(useFilesControllerGetReadingDoc)

describe('ReadingView', () => {
  beforeEach(() => useReadingDoc.mockReset())

  it('renders reading blocks and marks each original page when its text starts', () => {
    const doc: ReadingDocEntity = {
      version: 1,
      source: 'pdf',
      blocks: [
        { type: 'heading', level: 1, page: 1, text: 'Vectors' },
        { type: 'paragraph', page: 1, runs: [{ text: 'A vector' }, { text: ' has components.' }] },
        { type: 'list', ordered: false, page: 1, items: [[{ text: 'Choose a basis' }]] },
        { type: 'figure', page: 2, box: [0, 0, 1, 1] },
        { type: 'image', fileKey: 'reading/1/chart.png', alt: 'A chart' },
        { type: 'heading', level: 2, page: 3, text: 'Projection' },
        { type: 'list', ordered: true, page: 3, items: [[{ text: 'Find the dot product' }]] },
      ],
    }
    useReadingDoc.mockReturnValue({ data: doc } as never)

    render(<ReadingView postId="p1" fileId="f1" />)

    expect(screen.getByRole('heading', { level: 2, name: 'Vectors' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 3, name: 'Projection' })).toBeVisible()
    expect(screen.getByText('A vector has components.').tagName).toBe('P')
    const [bullets, steps] = screen.getAllByRole('list')
    expect(bullets.tagName).toBe('UL')
    expect(bullets).toHaveTextContent('Choose a basis')
    expect(steps.tagName).toBe('OL')
    expect(steps).toHaveTextContent('Find the dot product')
    expect(screen.getAllByText(/^p\. /).map((marker) => marker.textContent)).toEqual([
      'p. 1',
      'p. 3',
    ])
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('renders script-like text literally', () => {
    const text = '<script>alert("test")</script>'
    const doc: ReadingDocEntity = {
      version: 1,
      source: 'pdf',
      blocks: [{ type: 'paragraph', page: 1, runs: [{ text }] }],
    }
    useReadingDoc.mockReturnValue({ data: doc } as never)

    const { container } = render(<ReadingView postId="p1" fileId="f1" />)

    expect(screen.getByText(text)).toBeVisible()
    expect(container.querySelector('script')).toBeNull()
  })

  it('shows progress, then offers a retry after an error', () => {
    const refetch = vi.fn()
    useReadingDoc.mockReturnValue({ isPending: true } as never)
    const { rerender } = render(<ReadingView postId="p1" fileId="f1" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading Reading view')

    useReadingDoc.mockReturnValue({ isError: true, refetch } as never)
    rerender(<ReadingView postId="p1" fileId="f1" />)
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load Reading view')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })
})
