import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { closeDb, getDb, type Database } from '../lib/db.js'
import { logger } from '../lib/logger.js'
import { MIGRATIONS_DIR } from '../lib/paths.js'

/** Arbitrary but fixed: every runner uses this id to serialise migrations. */
const MIGRATION_LOCK_ID = 0x5a17_0001

export interface MigrateOptions {
  dir?: string
  log?: (message: string) => void
}

/**
 * Applies every .sql file in db/migrations that has not run yet, in filename
 * order. Each file runs in its own transaction together with the bookkeeping
 * row, so a failed migration leaves no trace. An advisory lock makes two
 * servers starting at once wait for each other instead of colliding.
 */
export async function runMigrations(db: Database, options: MigrateOptions = {}): Promise<string[]> {
  const dir = options.dir ?? MIGRATIONS_DIR
  const log = options.log ?? ((message: string) => logger.info(message))

  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    text PRIMARY KEY,
      checksum   text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `)

  const files = (await readdir(dir)).filter((file) => file.endsWith('.sql')).sort()
  const applied: string[] = []

  for (const file of files) {
    const sql = await readFile(path.join(dir, file), 'utf8')
    const checksum = createHash('sha256').update(sql).digest('hex')

    const didApply = await db.transaction(async (tx) => {
      await tx.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_ID])

      const existing = await tx.query<{ checksum: string }>(
        'SELECT checksum FROM schema_migrations WHERE version = $1',
        [file],
      )
      if (existing.rows[0]) {
        if (existing.rows[0].checksum !== checksum) {
          throw new Error(
            `Migration ${file} was edited after it was applied. ` +
              'Add a new migration instead of changing an applied one.',
          )
        }
        return false
      }

      await tx.exec(sql)
      await tx.query('INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)', [file, checksum])
      return true
    })

    if (didApply) {
      applied.push(file)
      log(`Applied migration ${file}`)
    }
  }

  return applied
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href

if (isMain) {
  const db = await getDb()
  try {
    const applied = await runMigrations(db)
    logger.info(applied.length > 0 ? `Applied ${applied.length} migration(s)` : 'Database is up to date')
  } catch (error) {
    logger.error('Migration failed', error)
    process.exitCode = 1
  } finally {
    await closeDb()
  }
}
