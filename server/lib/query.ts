import { TABLE_NAMES, type RowMap, type TableName } from '../db/types.js'
import type { Queryable } from './db.js'

/**
 * A small query builder over PostgreSQL.
 *
 * The API handlers were written against a hosted data client that returns
 * `{ data, error }` instead of throwing. This module keeps that contract, so
 * the handlers stay readable and unchanged in shape, while every statement is
 * built here as parameterised SQL.
 *
 *   const { data, error } = await db.from('beats').select('*').eq('status', 'published')
 *
 * Table and column names are never taken from user input: they are checked
 * against the known tables and a strict identifier pattern, then quoted. All
 * values go through placeholders.
 */

/** A failed statement. `message` is safe to show to a visitor; `details` is for the log. */
export class DbError extends Error {
  readonly code?: string
  readonly details?: string
  readonly hint?: string

  constructor(message: string, options: { code?: string; details?: string; hint?: string } = {}) {
    super(message)
    this.name = 'DbError'
    this.code = options.code
    this.details = options.details
    this.hint = options.hint
  }
}

export interface ManyResult<T> {
  data: T[]
  error: DbError | null
}

export interface SingleResult<T> {
  data: T
  error: DbError | null
}

export interface MaybeResult<T> {
  data: T | null
  error: DbError | null
}

type Row = Record<string, unknown>
type Operation = 'select' | 'insert' | 'update' | 'delete'
type Expectation = 'many' | 'one' | 'maybe'
type Operator = '=' | '<>' | '>' | '>=' | '<' | '<='

interface Filter {
  column: string
  operator: Operator | 'in' | 'is'
  value: unknown
}

interface Sort {
  column: string
  ascending: boolean
}

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/

function quote(identifier: string): string {
  if (!IDENTIFIER.test(identifier)) throw new DbError(`Unsafe identifier: ${identifier}`)
  return `"${identifier}"`
}

function assertTable(table: string): void {
  if (!(TABLE_NAMES as readonly string[]).includes(table)) {
    throw new DbError(`Unknown table: ${table}`)
  }
}

/**
 * Turns a JavaScript value into something the driver can send.
 * Objects and arrays become JSON text, which is what the jsonb columns expect.
 */
function toParameter(value: unknown): unknown {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') return JSON.stringify(value)
  return value
}

/** Postgres error codes that have a message a visitor can act on. */
function friendlyMessage(code: string | undefined): string {
  switch (code) {
    case '23505':
      return 'That record already exists.'
    case '23503':
      return 'This record is still referenced by other data.'
    case '23514':
      return 'One of the values is not allowed.'
    case '23502':
      return 'A required field is missing.'
    case '22P02':
    case '22003':
      return 'One of the values has the wrong format.'
    default:
      return 'The database could not complete this request.'
  }
}

function toDbError(error: unknown): DbError {
  if (error instanceof DbError) return error
  const candidate = error as { code?: unknown; message?: unknown; detail?: unknown; hint?: unknown }
  const code = typeof candidate?.code === 'string' ? candidate.code : undefined
  const raw = typeof candidate?.message === 'string' ? candidate.message : String(error)
  return new DbError(friendlyMessage(code), {
    code,
    details: raw,
    hint: typeof candidate?.detail === 'string' ? candidate.detail : undefined,
  })
}

export class TableQuery<T> implements PromiseLike<ManyResult<T>> {
  private operation: Operation = 'select'
  private columns = '*'
  private returning = false
  private filters: Filter[] = []
  private sorts: Sort[] = []
  private limitCount: number | undefined
  private locking = false
  private insertRows: Row[] = []
  private updateValues: Row = {}
  private increments: { column: string; amount: number }[] = []
  private expectation: Expectation = 'many'

  constructor(
    private readonly resolve: () => Queryable | Promise<Queryable>,
    private readonly table: string,
  ) {
    assertTable(table)
  }

  // -- Building -----------------------------------------------------------

  /** Columns to read. After insert/update/delete it turns the statement into a RETURNING one. */
  select(columns = '*'): this {
    this.columns = this.parseColumns(columns)
    if (this.operation !== 'select') this.returning = true
    return this
  }

  insert(values: Row | Row[]): this {
    this.operation = 'insert'
    this.insertRows = Array.isArray(values) ? values : [values]
    return this
  }

  update(values: Row): this {
    this.operation = 'update'
    this.updateValues = values
    return this
  }

  delete(): this {
    this.operation = 'delete'
    return this
  }

  eq(column: string, value: unknown): this {
    return this.filter(column, '=', value)
  }

  neq(column: string, value: unknown): this {
    return this.filter(column, '<>', value)
  }

  gt(column: string, value: unknown): this {
    return this.filter(column, '>', value)
  }

  gte(column: string, value: unknown): this {
    return this.filter(column, '>=', value)
  }

  lt(column: string, value: unknown): this {
    return this.filter(column, '<', value)
  }

  lte(column: string, value: unknown): this {
    return this.filter(column, '<=', value)
  }

  /**
   * Adds to a numeric column in the database rather than in JavaScript, so two
   * requests updating the same row cannot overwrite each other.
   */
  increment(column: string, amount = 1): this {
    if (!Number.isFinite(amount)) throw new DbError('increment() needs a number')
    if (this.operation === 'select') this.operation = 'update'
    this.increments.push({ column, amount })
    return this
  }

  /** `null` becomes IS NULL, a boolean becomes IS TRUE / IS FALSE. */
  is(column: string, value: null | boolean): this {
    return this.filter(column, 'is', value)
  }

  in(column: string, values: readonly unknown[]): this {
    if (!Array.isArray(values)) throw new DbError('in() needs an array of values')
    return this.filter(column, 'in', values)
  }

  order(column: string, options: { ascending?: boolean } = {}): this {
    this.sorts.push({ column, ascending: options.ascending !== false })
    return this
  }

  limit(count: number): this {
    this.limitCount = Math.max(0, Math.floor(count))
    return this
  }

  /**
   * Locks the selected rows until the transaction ends, so two transactions
   * cannot change the same row at the same time.
   */
  forUpdate(): this {
    this.locking = true
    return this
  }

  /** Expects exactly one row. A query that finds none, or several, is an error. */
  single(): PromiseLike<SingleResult<T>> {
    this.expectation = 'one'
    return this.resultAs<SingleResult<T>>()
  }

  /** Expects one row or none. Finding several is an error. */
  maybeSingle(): PromiseLike<MaybeResult<T>> {
    this.expectation = 'maybe'
    return this.resultAs<MaybeResult<T>>()
  }

  /** Runs the statement as a plain list of rows. */
  then<TResult1 = ManyResult<T>, TResult2 = never>(
    onfulfilled?: ((value: ManyResult<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return (this.run() as Promise<ManyResult<T>>).then(onfulfilled, onrejected)
  }

  /** The same statement, typed as the result its expectation produces. */
  private resultAs<R>(): PromiseLike<R> {
    const run = () => this.run() as Promise<R>
    return { then: (onfulfilled, onrejected) => run().then(onfulfilled, onrejected) }
  }

  // -- Executing ----------------------------------------------------------

  private filter(column: string, operator: Filter['operator'], value: unknown): this {
    this.filters.push({ column, operator, value })
    return this
  }

  private parseColumns(columns: string): string {
    const trimmed = columns.trim()
    if (trimmed === '*') return '*'
    const parts = trimmed.split(',').map((part) => part.trim())
    if (parts.length === 0 || parts.some((part) => part.length === 0)) {
      throw new DbError('select() needs at least one column')
    }
    return parts.map(quote).join(', ')
  }

  private buildWhere(params: unknown[]): string {
    if (this.filters.length === 0) return ''
    const clauses = this.filters.map((filter) => {
      const column = quote(filter.column)
      if (filter.operator === 'in') {
        const values = filter.value as readonly unknown[]
        if (values.length === 0) return 'false'
        params.push(values.map(toParameter))
        return `${column} = ANY($${params.length})`
      }
      if (filter.operator === 'is') {
        if (filter.value === null) return `${column} IS NULL`
        if (typeof filter.value === 'boolean') return `${column} IS ${filter.value ? 'TRUE' : 'FALSE'}`
        throw new DbError('is() only accepts null or a boolean')
      }
      params.push(toParameter(filter.value))
      return `${column} ${filter.operator} $${params.length}`
    })
    return ` WHERE ${clauses.join(' AND ')}`
  }

  private buildOrder(): string {
    if (this.sorts.length === 0) return ''
    const clauses = this.sorts.map(
      (sort) => `${quote(sort.column)} ${sort.ascending ? 'ASC' : 'DESC'} NULLS LAST`,
    )
    return ` ORDER BY ${clauses.join(', ')}`
  }

  private buildReturning(): string {
    return this.returning ? ` RETURNING ${this.columns}` : ''
  }

  private buildInsert(params: unknown[]): string {
    const rows = this.insertRows
    if (rows.length === 0) throw new DbError('insert() needs at least one row')

    // A column that is absent from a row gets the column default.
    const columns = [
      ...new Set(rows.flatMap((row) => Object.keys(row).filter((key) => row[key] !== undefined))),
    ]
    if (columns.length === 0) throw new DbError('insert() needs at least one column')

    const tuples = rows.map((row) => {
      const cells = columns.map((column) => {
        const value = row[column]
        if (value === undefined) return 'DEFAULT'
        params.push(toParameter(value))
        return `$${params.length}`
      })
      return `(${cells.join(', ')})`
    })

    return `INSERT INTO ${quote(this.table)} (${columns.map(quote).join(', ')}) VALUES ${tuples.join(', ')}${this.buildReturning()}`
  }

  private buildUpdate(params: unknown[]): string {
    const assignments = Object.entries(this.updateValues)
      .filter(([, value]) => value !== undefined)
      .map(([column, value]) => {
        params.push(toParameter(value))
        return `${quote(column)} = $${params.length}`
      })
    for (const { column, amount } of this.increments) {
      params.push(amount)
      assignments.push(`${quote(column)} = ${quote(column)} + $${params.length}`)
    }
    if (assignments.length === 0) throw new DbError('update() needs at least one column')
    if (this.filters.length === 0) throw new DbError('update() needs a filter')
    return `UPDATE ${quote(this.table)} SET ${assignments.join(', ')}${this.buildWhere(params)}${this.buildReturning()}`
  }

  private buildDelete(params: unknown[]): string {
    if (this.filters.length === 0) throw new DbError('delete() needs a filter')
    return `DELETE FROM ${quote(this.table)}${this.buildWhere(params)}${this.buildReturning()}`
  }

  private build(params: unknown[]): string {
    switch (this.operation) {
      case 'insert':
        return this.buildInsert(params)
      case 'update':
        return this.buildUpdate(params)
      case 'delete':
        return this.buildDelete(params)
      default: {
        const limit = this.limitCount === undefined ? '' : ` LIMIT ${this.limitCount}`
        const lock = this.locking ? ' FOR UPDATE' : ''
        return `SELECT ${this.columns} FROM ${quote(this.table)}${this.buildWhere(params)}${this.buildOrder()}${limit}${lock}`
      }
    }
  }

  private async run(): Promise<ManyResult<T> | SingleResult<T> | MaybeResult<T>> {
    try {
      const params: unknown[] = []
      const sql = this.build(params)
      const queryable = await this.resolve()
      const result = await queryable.query<Row>(sql, params)

      // Statements without RETURNING produce no rows to hand back.
      if (this.operation !== 'select' && !this.returning) return { data: null, error: null }

      const rows = result.rows as T[]
      if (this.expectation === 'many') return { data: rows, error: null }
      if (rows.length === 1) return { data: rows[0], error: null }
      if (rows.length === 0 && this.expectation === 'maybe') return { data: null, error: null }
      return {
        data: null,
        error: new DbError(rows.length === 0 ? 'No matching record was found.' : 'More than one record matched.', {
          code: rows.length === 0 ? 'PGRST116' : 'PGRST117',
        }),
      }
    } catch (error) {
      return { data: null, error: toDbError(error) }
    }
  }
}

export interface TableClient {
  from<K extends TableName>(table: K): TableQuery<RowMap[K]>
}

/**
 * Creates a client bound to a database. Pass a function so the connection is
 * looked up when the query runs, not when the client is created.
 */
export function createTableClient(resolve: () => Queryable | Promise<Queryable>): TableClient {
  return {
    from<K extends TableName>(table: K): TableQuery<RowMap[K]> {
      return new TableQuery<RowMap[K]>(resolve, table)
    },
  }
}
