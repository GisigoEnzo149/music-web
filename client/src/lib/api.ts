export interface FieldError {
  path: string
  message: string
}

/** An error returned by the API, with the per-field messages the server sent. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: FieldError[]

  constructor(status: number, code: string, message: string, details: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = Array.isArray(details) ? (details as FieldError[]) : []
  }

  /** Field name to message, for showing errors next to inputs. */
  get fieldErrors(): Record<string, string> {
    const errors: Record<string, string> = {}
    for (const detail of this.details) {
      if (detail.path && !(detail.path in errors)) errors[detail.path] = detail.message
    }
    return errors
  }
}

/**
 * Calls the API with same-origin credentials. Paths are always relative, so
 * the browser never needs to know which port the server runs on.
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const isForm = init.body instanceof FormData
  if (!isForm && init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(path, { ...init, headers, credentials: 'same-origin' })
  if (response.status === 204) return undefined as T

  const text = await response.text()
  let payload: unknown = null
  try {
    payload = text ? JSON.parse(text) : null
  } catch {
    payload = null
  }

  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error
    throw new ApiError(
      response.status,
      error?.code ?? 'error',
      error?.message ?? `Request failed (${response.status})`,
      error?.details,
    )
  }
  return payload as T
}

/** Builds a multipart body from JSON values and optional files. */
export function toFormData(
  values: Record<string, unknown>,
  files: Record<string, File | null | undefined>,
): FormData {
  const form = new FormData()
  form.append('data', JSON.stringify(values))
  for (const [field, file] of Object.entries(files)) {
    if (file) form.append(field, file)
  }
  return form
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}
