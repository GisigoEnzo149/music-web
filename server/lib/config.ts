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

  sessionTtlHours: positiveInt(process.env.SESSION_TTL_HOURS, 168),

  /** Enable when running behind a reverse proxy so req.ip is the real client. */
  trustProxy: process.env.TRUST_PROXY === 'true',

  /** Apply pending migrations automatically when the server starts. */
  autoMigrate: process.env.AUTO_MIGRATE !== 'false',
} as const
