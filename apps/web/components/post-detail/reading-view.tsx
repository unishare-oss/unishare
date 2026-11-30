import { Fragment } from 'react'
import { Button } from '@/components/ui/button'
import { useFilesControllerGetReadingDoc } from '@/src/lib/api/generated/files/files'
import type {
  ReadingHeadingEntity,
  ReadingListBlockEntity,
  ReadingParagraphEntity,
  ReadingTextRunEntity,
} from '@/src/lib/api/generated/unishareAPI.schemas'
import { ReadingFigure, ReadingFigureGroup } from './reading-figure'
import { readingTypographyClassName } from './reading-paper'

type TextBlock = ReadingHeadingEntity | ReadingParagraphEntity | ReadingListBlockEntity

function runText(runs: ReadingTextRunEntity[]) {
  return runs.map((run) => run.text).join('')
}

function ReadingBlock({ block }: { block: TextBlock }) {
  switch (block.type) {
    case 'heading': {
      const Heading = block.level === 1 ? 'h2' : 'h3'
      return (
        <Heading className="mt-2.5 font-body text-xl leading-[1.3] font-semibold tracking-[-0.01em]">
          {block.text}
        </Heading>
      )
    }
    case 'paragraph':
      return <p>{runText(block.runs)}</p>
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul'
      return (
        <List className={block.ordered ? 'list-decimal ps-6' : 'list-disc ps-6'}>
          {block.items.map((runs, index) => (
            <li key={index}>{runText(runs)}</li>
          ))}
        </List>
      )
    }
  }
}

export function ReadingView({
  postId,
  fileId,
  loadOriginal,
  onOpenOriginal,
}: {
  postId: string
  fileId: string
  loadOriginal: (fileId: string, signal: AbortSignal) => Promise<string>
  onOpenOriginal: (page: number) => void
}) {
  const {
    data: doc,
    isPending,
    isError,
    refetch,
  } = useFilesControllerGetReadingDoc(postId, fileId, { query: { select: (res) => res.data } })
  if (isPending) {
    return (
      <p role="status" className="py-4 text-sm text-text-muted">
        Loading Reading view…
      </p>
    )
  }
  if (isError || !doc) {
    return (
      <div className="flex flex-wrap items-center gap-2 py-4 text-sm text-text-muted">
        <p role="alert">Couldn’t load Reading view.</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    )
  }

  const blocks = doc.blocks.filter((block) => block.type !== 'image')
  return (
    <ReadingFigureGroup fileId={fileId} loadOriginal={loadOriginal} onOpenOriginal={onOpenOriginal}>
      <div className={`grid max-w-[66ch] gap-[18px] wrap-anywhere ${readingTypographyClassName}`}>
        {blocks.map((block, index) => (
          <Fragment key={index}>
            {blocks[index - 1]?.page !== block.page && (
              <p className="font-mono text-[11px] leading-normal text-text-muted">
                p. {block.page}
              </p>
            )}
            {block.type === 'figure' ? (
              <ReadingFigure key={[block.page, ...block.box].join(':')} block={block} />
            ) : (
              <ReadingBlock block={block} />
            )}
          </Fragment>
        ))}
      </div>
    </ReadingFigureGroup>
  )
}
