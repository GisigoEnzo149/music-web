import 'dotenv/config'

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',

  /** The React app and the API are served from the same port. */
  port: positiveInt(process.env.PORT, 3000),

  /** A real PostgreSQL server. When empty, the embedded engine is used. */
  databaseUrl: process.env.DATABASE_URL?.trim() || undefined,

  /** How long an administrator login stays valid, in hours. */
  adminSessionTtlHours: positiveInt(process.env.ADMIN_SESSION_TTL_HOURS, 24),

  /** Enable when running behind a reverse proxy so req.ip is the real client. */
  trustProxy: process.env.TRUST_PROXY === 'true',

  /** Apply pending migrations automatically when the server starts. */
  autoMigrate: process.env.AUTO_MIGRATE !== 'false',

  /**
   * Secret used to sign the short-lived links for uploads and private
   * downloads. A random key is used for the life of the process when unset.
   */
  storageSigningKey: process.env.STORAGE_SIGNING_KEY?.trim() || undefined,

  /** Shared secret a payment provider must present with its webhook. */
  paymentWebhookSecret:
    process.env.FLUTTERWAVE_WEBHOOK_HASH?.trim() || process.env.PAYMENT_WEBHOOK_SECRET?.trim() || '',

  /** Public form submissions (bookings, checkout) allowed per IP per window. */
  publicWriteLimit: positiveInt(process.env.PUBLIC_WRITE_LIMIT, 60),
  publicWriteWindowMs: positiveInt(process.env.PUBLIC_WRITE_WINDOW_MS, 5 * 60 * 1000),
  rateLimitEnabled: process.env.NODE_ENV !== 'test' && process.env.RATE_LIMIT !== 'false',
} as const
