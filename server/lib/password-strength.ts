/**
 * Password rules for administrator accounts. The API is the only place that
 * checks them, so this file stays free of Node-only imports.
 */
export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_LENGTH = 128

const COMMON_WORDS = ['password', 'qwerty', '123456', 'admin', 'letmein', 'welcome', 'asapsky', 'iloveyou']

/** Returns null when the password is acceptable, otherwise the reason it is not. */
export function checkPasswordStrength(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters.`
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Use at most ${PASSWORD_MAX_LENGTH} characters.`
  }
  if (/^(.)\1+$/.test(password)) {
    return 'That is one repeated character. Pick something harder to guess.'
  }
  const lowered = password.toLowerCase()
  const isCommon = COMMON_WORDS.some(
    (word) => lowered === word || lowered.startsWith(`${word}123`) || lowered.startsWith(`${word}@`),
  )
  if (isCommon) {
    return 'That password is too common. Pick something harder to guess.'
  }
  return null
}
