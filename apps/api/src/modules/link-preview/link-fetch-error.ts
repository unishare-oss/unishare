export enum LinkCopyReason {
  blocked = 'blocked',
  unreachable = 'unreachable',
  redirects = 'redirects',
  too_large = 'too_large',
  timeout = 'timeout',
  wrong_type = 'wrong_type',
  not_a_file = 'not_a_file',
  needs_sign_in = 'needs_sign_in',
  couldnt_export = 'couldnt_export',
  daily_limit = 'daily_limit',
}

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
