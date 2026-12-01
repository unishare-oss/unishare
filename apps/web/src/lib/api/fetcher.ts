interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
  trace_id?: string
}

/**
 * Carries the HTTP status alongside the server's message, so a caller can tell a 503 (a feature
 * is switched off) from a 403 (this user may not) from a 500 (something broke) — all of which
 * previously arrived as an indistinguishable `Error` and were rendered as one opaque string.
 *
 * Extends `Error`, so every existing `catch` that only reads `.message` is unaffected.
 *
 * `traceId` is the API's OpenTelemetry trace id. It is shown to users as an "Error ID" so a bug
 * report can be looked up in Grafana/Tempo.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly traceId?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export const customFetch = async <T>(url: string, options: RequestInit = {}): Promise<T> => {
  const isFormData = options.body instanceof FormData
  const response = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
  })

  // 204 No Content has no body to read (the API answers some deletes this way).
  if (response.status === 204) {
    return { data: undefined, status: response.status, headers: response.headers } as unknown as T
  }

  const json: ApiResponse<unknown> = await response.json()

  if (!response.ok) {
    throw new ApiError(
      json.message ?? 'An error occurred',
      response.status,
      json.trace_id ?? response.headers.get('x-trace-id') ?? undefined,
    )
  }

  return {
    data: json.data,
    message: json.message,
    status: response.status,
    headers: response.headers,
  } as unknown as T
}
