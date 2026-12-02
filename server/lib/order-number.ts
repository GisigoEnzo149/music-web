import { randomBytes } from 'node:crypto'

// No 0/O/1/I: the reference is read aloud and typed by hand.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** Builds a reference such as SKY-20261201-7Q2K9X. 32^6 gives about a billion combinations per day. */
export function generateOrderNumber(now: Date = new Date()): string {
  const year = now.getUTCFullYear()
  const month = String(now.getUTCMonth() + 1).padStart(2, '0')
  const day = String(now.getUTCDate()).padStart(2, '0')

  let suffix = ''
  for (const byte of randomBytes(6)) {
    suffix += ALPHABET[byte % ALPHABET.length]
  }
  return `SKY-${year}${month}${day}-${suffix}`
}
