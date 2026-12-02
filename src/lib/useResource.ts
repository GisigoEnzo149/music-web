import { useCallback, useEffect, useState } from 'react'
import { api, errorMessage } from './api'

interface Resource<T> {
  /** `undefined` until the first response has arrived, so `= []` defaults work. */
  data: T | undefined
  error: string | null
  /** True until the response for the current request has arrived. */
  loading: boolean
  reload: () => void
}

/**
 * Loads `path` on mount, again whenever the path changes, and on demand.
 *
 * `loading` is derived from which request has finished rather than stored, so
 * it cannot get stuck on or off, and a response for an outdated request is
 * never shown.
 */
export function useResource<T>(path: string): Resource<T> {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<{ key: string; data: T | null; error: string | null } | null>(null)
  const key = `${version}:${path}`
  const current = result?.key === key ? result : null

  useEffect(() => {
    let cancelled = false
    api<T>(path)
      .then((data) => {
        if (!cancelled) setResult({ key, data, error: null })
      })
      .catch((cause: unknown) => {
        if (!cancelled) setResult({ key, data: null, error: errorMessage(cause) })
      })
    return () => {
      cancelled = true
    }
  }, [path, key])

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  return { data: current?.data ?? undefined, error: current?.error ?? null, loading: current === null, reload }
}
