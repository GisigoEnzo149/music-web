import type { Queryable } from './db.js'
import { createTableClient, type TableClient } from './query.js'
import { getDb } from './db.js'

/**
 * The database the API handlers talk to. The connection is looked up when a
 * query runs, so this can be imported anywhere without opening one early.
 */
export const db: TableClient = createTableClient(() => getDb())

/**
 * A client bound to an open transaction. Every write made through it is
 * committed together, or not at all.
 *
 *   await database.transaction(async (tx) => {
 *     const txDb = transactionClient(tx)
 *     ...
 *   })
 */
export function transactionClient(tx: Queryable): TableClient {
  return createTableClient(() => tx)
}

/**
 * Runs `fn` inside a transaction and returns its result. Everything `fn`
 * writes through the client it is given is committed together, or not at all.
 */
export async function withTransaction<T>(fn: (txDb: TableClient) => Promise<T>): Promise<T> {
  const database = await getDb()
  return database.transaction((tx) => fn(transactionClient(tx)))
}
