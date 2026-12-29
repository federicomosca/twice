/**
 * Read and write the rows of the open vault. In the SQL `:name` stands for a
 * value, given apart: `oneRow('SELECT * FROM items WHERE id = :id', { id })`.
 */
import type { BindParams, SqlValue } from 'sql.js'
import { getDatabase } from '../vault/current'
import { persistDatabase } from '../vault/saveVault'
import type { DocumentPlace, Owner } from './types'

export { nowIso } from '../lib/formatDate'

export type Row = Record<string, SqlValue>

/** Values by name of column. Yes and no are saved as 1 and 0. */
type Values = Record<string, SqlValue | boolean | undefined>

/** The table of what links, documents, people… belong to. */
export const TABLE_OF = { project: 'projects', topic: 'topics', item: 'items' } as const

export const isOwner = (place: DocumentPlace): place is Owner => place.kind in TABLE_OF

const named = (values: Values) =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [`:${name}`, value])) as BindParams

/* ---------- Read ---------- */

/** The rows, as the `T` that the columns in `schema.ts` make: it is not checked. */
export function allRows<T = Row>(sql: string, values: Values = {}): T[] {
  const stmt = getDatabase().prepare(sql)
  try {
    stmt.bind(named(values))
    // Not `getAsObject`: it reads the names again at each row, four times slower.
    const names = stmt.getColumnNames()
    const rows: Row[] = []
    while (stmt.step()) {
      const saved = stmt.get()
      const row: Row = {}
      for (let i = 0; i < names.length; i++) row[names[i]] = saved[i]
      rows.push(row)
    }
    return rows as T[]
  } finally {
    stmt.free()
  }
}

export function oneRow<T = Row>(sql: string, values: Values = {}): T | null {
  return allRows<T>(sql, values)[0] ?? null
}

/** How many: `countRows('items WHERE topic_id = :id', { id })`. */
export function countRows(from: string, values: Values = {}): number {
  return oneRow<{ n: number }>(`SELECT COUNT(*) AS n FROM ${from}`, values)!.n
}

/* ---------- Write ---------- */

/** Change the vault, which is saved shortly after. */
export function write(sql: string, values: Values = {}): void {
  getDatabase().run(sql, named(values))
  persistDatabase()
}

/** The columns with a value: `undefined` leaves one as it is, or as the table starts it. */
const given = (values: Values) => Object.keys(values).filter((name) => values[name] !== undefined)

/** Add a row and return its id, a new one unless it is among the values. */
export function insertRow(table: string, values: Values): string {
  const row = { id: crypto.randomUUID(), ...values }
  const names = given(row)
  write(
    `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map((n) => `:${n}`).join(', ')})`,
    row,
  )
  return row.id
}

export function updateRow(table: string, id: string, values: Values): void {
  const names = given(values)
  if (names.length === 0) return
  write(`UPDATE ${table} SET ${names.map((n) => `${n} = :${n}`).join(', ')} WHERE id = :id`, {
    ...values,
    id,
  })
}

export function deleteRow(table: string, id: string): void {
  write(`DELETE FROM ${table} WHERE id = :id`, { id })
}

/* ---------- Order chosen by the user ---------- */

/** The place after the last one: `nextPlace('book_chapters WHERE book_id = :id', { id })`. */
export function nextPlace(from: string, values: Values = {}, column = 'sort_order'): number {
  return oneRow<{ next: number }>(
    `SELECT COALESCE(MAX(${column}), -1) + 1 AS next FROM ${from}`,
    values,
  )!.next
}

export function saveOrder(table: string, ids: string[], column = 'sort_order'): void {
  ids.forEach((id, place) => updateRow(table, id, { [column]: place }))
}
