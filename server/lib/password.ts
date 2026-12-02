import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from 'node:crypto'

function scrypt(password: string, salt: Buffer, keyLength: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) reject(error)
      else resolve(derivedKey)
    })
  })
}

/**
 * Password hashing with scrypt, the memory-hard KDF built into Node.
 * No native module to compile, and the parameters are stored with each hash
 * so they can be raised later without breaking existing passwords.
 *
 * N = 2^16, r = 8, p = 1 costs about 64 MB of memory per check, which is
 * expensive for an attacker and still fast enough for a login.
 */
const COST = 2 ** 16
const BLOCK_SIZE = 8
const PARALLELIZATION = 1
const KEY_LENGTH = 64
const MAX_MEMORY = 128 * 1024 * 1024

const SCRYPT_OPTIONS = { N: COST, r: BLOCK_SIZE, p: PARALLELIZATION, maxmem: MAX_MEMORY }

export { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH, checkPasswordStrength } from '../../shared/password-strength.js'

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const derived = await scrypt(password, salt, KEY_LENGTH, SCRYPT_OPTIONS)
  return [
    'scrypt',
    COST,
    BLOCK_SIZE,
    PARALLELIZATION,
    salt.toString('base64url'),
    derived.toString('base64url'),
  ].join('$')
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false

  const [, cost, blockSize, parallelization, saltPart, hashPart] = parts
  const salt = Buffer.from(saltPart, 'base64url')
  const expected = Buffer.from(hashPart, 'base64url')
  const costN = Number(cost)
  const r = Number(blockSize)
  const p = Number(parallelization)
  if (!Number.isInteger(costN) || !Number.isInteger(r) || !Number.isInteger(p)) return false

  const derived = await scrypt(password, salt, expected.length, {
    N: costN,
    r,
    p,
    maxmem: MAX_MEMORY,
  })

  return derived.length === expected.length && timingSafeEqual(derived, expected)
}

/**
 * A well-formed hash that no password matches. Verifying against it when an
 * account does not exist keeps login timing constant, so the response time
 * does not reveal which email addresses are registered.
 */
export const DUMMY_PASSWORD_HASH = [
  'scrypt',
  COST,
  BLOCK_SIZE,
  PARALLELIZATION,
  Buffer.alloc(16, 7).toString('base64url'),
  Buffer.alloc(KEY_LENGTH, 11).toString('base64url'),
].join('$')

/** A strong random password, used when the seed script runs without a terminal. */
export function generatePassword(): string {
  return randomBytes(18).toString('base64url')
}
