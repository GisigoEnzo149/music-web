/**
 * Remembers which email was used for an order, on this device only, so the
 * customer can reopen the order page without typing it again. No password or
 * token is stored: the email is still required by the server on every request.
 */
const STORAGE_KEY = 'asap_sky_orders'

type Stored = Record<string, string>

function readAll(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? (parsed as Stored) : {}
  } catch {
    return {}
  }
}

export function rememberOrderEmail(orderNumber: string, email: string): void {
  try {
    const all = readAll()
    all[orderNumber.toUpperCase()] = email
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    // Storage can be unavailable (private browsing); the email can still be typed.
  }
}

export function getOrderEmail(orderNumber: string): string | null {
  return readAll()[orderNumber.toUpperCase()] ?? null
}
