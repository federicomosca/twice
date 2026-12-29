/** Small helpers to read rows from the open vault. */
import type { BindParams, SqlValue } from 'sql.js'
import { getDatabase } from './client'

export function bool(n: number | null | undefined): boolean {
  return Boolean(n)
}

export function allRows(sql: string, params: BindParams = {}): Record<string, SqlValue>[] {
  const stmt = getDatabase().prepare(sql)
  try {
    stmt.bind(params)
    // Not `getAsObject`: it reads the names again at each row, four times slower.
    const names = stmt.getColumnNames()
    const rows: Record<string, SqlValue>[] = []
    while (stmt.step()) {
      const values = stmt.get()
      const row: Record<string, SqlValue> = {}
      for (let i = 0; i < names.length; i++) row[names[i]] = values[i]
      rows.push(row)
    }
    return rows
  } finally {
    stmt.free()
  }
}

export function oneRow(sql: string, params: BindParams): Record<string, SqlValue> | null {
  return allRows(sql, params)[0] ?? null
}

export { nowIso } from '../lib/formatDate'
