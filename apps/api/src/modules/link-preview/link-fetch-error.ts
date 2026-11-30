import { LinkCopyReason } from '@/generated/prisma/enums'

export { LinkCopyReason }

export class LinkFetchError extends Error {
  constructor(
    public readonly reason: LinkCopyReason,
    message: string = reason,
    public readonly previewMessage?: string,
  ) {
    super(message)
    this.name = 'LinkFetchError'
  }
}
