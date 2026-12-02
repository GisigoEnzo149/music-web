import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { Pool, types as pgTypes, type PoolClient } from 'pg'
import { PGlite, type Transaction } from '@electric-sql/pglite'
import { DATA_DIR } from './paths.js'
import { logger } from './logger.js'

export interface QueryResult<T> {
  rows: T[]
  rowCount: number
}

/** Anything that can run SQL: the pool, a transaction, or the embedded engine. */
export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>
  /** Runs a script that may contain several statements. Takes no parameters. */
  exec(sql: string): Promise<void>
}

export interface Database extends Queryable {
  readonly driver: 'postgres' | 'pglite'
  /** Runs `fn` inside a transaction and commits, or rolls back if it throws. */
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>
  close(): Promise<void>
}

export interface CreateDatabaseOptions {
  /** PostgreSQL connection string. Falls back to DATABASE_URL. */
  url?: string
  /** Embedded engine data directory, or 'memory://' for a throwaway database. */
  dataDir?: string | 'memory://'
}

// ---------------------------------------------------------------------------
// Value conversion
// ---------------------------------------------------------------------------

/**
 * By default the drivers hand back timestamps as Date objects and bigint and
 * numeric columns as strings. The API returns plain JSON, so they are
 * converted once here: timestamps become ISO strings, dates stay as
 * 'YYYY-MM-DD', and money, counters and ids become numbers.
 */
function toIsoString(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString()
}

function toNumber(value: string): number | string {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : value
}

const VALUE_PARSERS: Record<number, (value: string) => unknown> = {
  [pgTypes.builtins.INT8]: toNumber,
  [pgTypes.builtins.NUMERIC]: toNumber,
  [pgTypes.builtins.TIMESTAMPTZ]: toIsoString,
  [pgTypes.builtins.TIMESTAMP]: (value) => toIsoString(`${value}Z`),
  [pgTypes.builtins.DATE]: (value) => value,
}

for (const [oid, parser] of Object.entries(VALUE_PARSERS)) {
  pgTypes.setTypeParser(Number(oid), parser as (value: string) => unknown)
}

const PGLITE_PARSERS = Object.fromEntries(
  Object.entries(VALUE_PARSERS).map(([oid, parser]) => [Number(oid), parser]),
) as Record<number, (value: string) => unknown>

// ---------------------------------------------------------------------------
// PostgreSQL server (the `pg` driver)
// ---------------------------------------------------------------------------

function wrapPg(target: Pool | PoolClient): Queryable {
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      const result = await target.query(sql, params)
      return { rows: result.rows as T[], rowCount: result.rowCount ?? result.rows.length }
    },
    async exec(sql: string) {
      await target.query(sql)
    },
  }
}

async function createPostgresDatabase(connectionString: string): Promise<Database> {
  const pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  })

  try {
    await pool.query('SELECT 1')
  } catch (error) {
    await pool.end().catch(() => undefined)
    throw new Error(
      'Could not connect to PostgreSQL. Check that the server is running and that DATABASE_URL is correct.',
      { cause: error },
    )
  }

  const base = wrapPg(pool)
  return {
    driver: 'postgres',
    query: base.query,
    exec: base.exec,
    async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await fn(wrapPg(client))
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined)
        throw error
      } finally {
        client.release()
      }
    },
    async close() {
      await pool.end()
    },
  }
}

// ---------------------------------------------------------------------------
// Embedded PostgreSQL (PGlite): the same engine compiled to WebAssembly, so the
// SQL, types and migrations are identical. It runs inside this process and
// stores its data in a folder, which makes the app runnable with no install.
// ---------------------------------------------------------------------------

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM means the process exists but belongs to another user.
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/**
 * The embedded engine allows a single process at a time. A lock file with the
 * owner's PID stops a second process (for example `npm run db:seed`) from
 * opening the same data folder while the server is running.
 */
function acquireDataDirLock(dataDir: string): () => void {
  const lockPath = `${dataDir}.lock`
  fs.mkdirSync(path.dirname(dataDir), { recursive: true })

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const handle = fs.openSync(lockPath, 'wx')
      fs.writeSync(handle, String(process.pid))
      fs.closeSync(handle)
      return () => {
        try {
          fs.unlinkSync(lockPath)
        } catch {
          // Already gone; nothing to release.
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      const holder = Number(fs.readFileSync(lockPath, 'utf8').trim())
      if (Number.isInteger(holder) && holder !== process.pid && isProcessAlive(holder)) {
        throw new Error(
          `The embedded database at ${dataDir} is in use by another process (PID ${holder}). ` +
            'Stop the running app first, or point DATABASE_URL at a PostgreSQL server.',
        )
      }
      fs.unlinkSync(lockPath) // stale lock from a crashed process
    }
  }
  throw new Error(`Could not lock the embedded database at ${dataDir}`)
}

function wrapPGlite(target: PGlite | Transaction): Queryable {
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      const result = await target.query<T>(sql, params as unknown[])
      return { rows: result.rows, rowCount: result.rowCount ?? result.affectedRows ?? result.rows.length }
    },
    async exec(sql: string) {
      await target.exec(sql)
    },
  }
}

async function createPGliteDatabase(dataDir: string | 'memory://'): Promise<Database> {
  const inMemory = dataDir === 'memory://'
  const releaseLock = inMemory ? () => undefined : acquireDataDirLock(dataDir)

  let pg: PGlite
  try {
    // Passing an explicit undefined as the first argument makes this version
    // of the engine ignore the options object, so the in-memory case gets the
    // options on their own.
    pg = inMemory ? new PGlite({ parsers: PGLITE_PARSERS }) : new PGlite(dataDir, { parsers: PGLITE_PARSERS })
    await pg.waitReady
  } catch (error) {
    releaseLock()
    throw new Error(
      `Could not open the embedded database at ${dataDir}. ` +
        'If the folder is damaged, stop the app, delete it and run `npm run db:migrate` again.',
      { cause: error },
    )
  }

  const base = wrapPGlite(pg)
  return {
    driver: 'pglite',
    query: base.query,
    exec: base.exec,
    async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
      return pg.transaction((tx) => fn(wrapPGlite(tx)))
    },
    async close() {
      await pg.close()
      releaseLock()
    },
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function createDatabase(options: CreateDatabaseOptions = {}): Promise<Database> {
  if (options.url) {
    logger.info('Using the PostgreSQL server from the given connection string')
    return createPostgresDatabase(options.url)
  }
  // An explicit data directory means "use the embedded engine", whatever the
  // environment says. Only the default (no options) consults DATABASE_URL.
  if (!options.dataDir) {
    const url = process.env.DATABASE_URL?.trim()
    if (url) {
      logger.info('Using the PostgreSQL server from DATABASE_URL')
      return createPostgresDatabase(url)
    }
  }
  const dataDir = options.dataDir ?? DATA_DIR
  logger.info(inMemoryLabel(dataDir))
  return createPGliteDatabase(dataDir)
}

function inMemoryLabel(dataDir: string | 'memory://'): string {
  return dataDir === 'memory://'
    ? 'Using an in-memory embedded PostgreSQL database'
    : `Using the embedded PostgreSQL engine (data in ${dataDir})`
}

let shared: Database | null = null

/** The process-wide database used by the server and the command-line scripts. */
export async function getDb(): Promise<Database> {
  if (!shared) shared = await createDatabase()
  return shared
}

/** Points the process at an existing database. Used by the tests. */
export function useDatabase(db: Database): void {
  shared = db
}

export async function closeDb(): Promise<void> {
  if (!shared) return
  const db = shared
  shared = null
  await db.close()
}
