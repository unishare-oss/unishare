export interface LinkCopyRequest {
  id: string
  authorId: string
  externalUrl?: string | null
  description?: string | null
}

export type LinkCopySource = Pick<LinkCopyRequest, 'externalUrl' | 'description'>
