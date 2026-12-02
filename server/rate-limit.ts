import { rateLimit } from 'express-rate-limit'
import { config } from './lib/config.js'

interface LimiterOptions {
  windowMs: number
  limit: number
  message: string
}

/**
 * A per-IP request cap for public endpoints that can be abused. Disabled under
 * NODE_ENV=test so the test suite is not throttled by its own requests.
 */
export function createLimiter({ windowMs, limit, message }: LimiterOptions) {
  return rateLimit({
    windowMs,
    limit: config.isProduction ? limit : limit * 3,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // X-Forwarded-For is only trusted when TRUST_PROXY=true, which is a
    // deployment choice rather than a misconfiguration to warn about here.
    validate: { xForwardedForHeader: false },
    skip: () => config.env === 'test',
    // The public pages read errors as a plain string with an optional code.
    message: { error: message, code: 'too_many_requests' },
  })
}
