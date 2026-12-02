import type { IncomingHttpHeaders } from 'node:http'

/**
 * The request and response the API handlers see. Express already provides
 * everything they use, so these are the parts of it the handlers rely on.
 */
export interface ApiRequest {
  method: string
  // Query parameters and the parsed JSON body are whatever the client sent.
  /* eslint-disable @typescript-eslint/no-explicit-any */
  query: Record<string, any>
  body: any
  /* eslint-enable @typescript-eslint/no-explicit-any */
  headers: IncomingHttpHeaders
  socket: { remoteAddress?: string }
  /** The client address, already adjusted for a trusted proxy when one is configured. */
  ip?: string
}

export interface ApiResponse {
  status(code: number): ApiResponse
  json(body: unknown): void
  setHeader(name: string, value: string): void
  redirect(status: number, url: string): void
  end(): void
}

export type ApiHandler = (req: ApiRequest, res: ApiResponse) => Promise<unknown> | unknown
