import type { ReadingStatus } from '@/generated/prisma/client'

export const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export type TextRun = { text: string; bold?: boolean; italic?: boolean }

export type ReadingBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string; page?: number }
  | { type: 'paragraph'; runs: TextRun[]; page?: number }
  | { type: 'list'; ordered: boolean; items: TextRun[][]; page?: number }
  | { type: 'figure'; page: number; box: [number, number, number, number] }
  | { type: 'image'; fileKey: string; alt?: string; url?: string }

export type ReadingDoc = { version: number; source: 'pdf' | 'docx'; blocks: ReadingBlock[] }

export type ReadingBuildResult =
  | { status: typeof ReadingStatus.READY; doc: ReadingDoc }
  | {
      status:
        typeof ReadingStatus.SCANNED | typeof ReadingStatus.TOO_LONG | typeof ReadingStatus.FAILED
      doc?: never
    }
