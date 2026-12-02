import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Walks up from this file until it finds the folder that holds package.json.
 * That keeps paths correct both when running from source (tsx) and from the
 * compiled output in dist-server/.
 */
function findProjectRoot(startDir: string): string {
  let dir = startDir
  for (;;) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir
    const parent = path.dirname(dir)
    if (parent === dir) throw new Error('Could not locate the project root (no package.json found)')
    dir = parent
  }
}

export const PROJECT_ROOT = findProjectRoot(path.dirname(fileURLToPath(import.meta.url)))

export const MIGRATIONS_DIR = path.join(PROJECT_ROOT, 'server', 'db', 'migrations')

/** Uploaded files. `public` is served to visitors, `private` only to paid customers. */
export const UPLOADS_DIR = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(PROJECT_ROOT, 'uploads')
export const PUBLIC_UPLOADS_DIR = path.join(UPLOADS_DIR, 'public')
export const PRIVATE_UPLOADS_DIR = path.join(UPLOADS_DIR, 'private')

/** The React app: source in client/, built output in client/dist/. */
export const CLIENT_DIR = path.join(PROJECT_ROOT, 'client')
export const CLIENT_DIST_DIR = path.join(CLIENT_DIR, 'dist')

/** Where the embedded PostgreSQL engine keeps its data when DATABASE_URL is not set. */
export const DATA_DIR = process.env.PGLITE_DATA_DIR
  ? path.resolve(process.env.PGLITE_DATA_DIR)
  : path.join(PROJECT_ROOT, 'data', 'pglite')
