/** Accounts: the clients that projects belong to. */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { tr } from '../lib/i18n/tr'
import { getDatabase, persistDatabase } from './client'
import { allRows, bool, nowIso, oneRow } from './rows'
import { ACCOUNT_COLORS, type Account } from './types'

export function mapAccount(r: Record<string, SqlValue>): Account {
  return {
    id: String(r.id),
    name: String(r.name),
    active: bool(Number(r.active)),
    notes: String(r.notes ?? ''),
    color: String(r.color || ACCOUNT_COLORS[2]),
    created_at: String(r.created_at),
  }
}

function nextAccountColor(): string {
  const n = Number(
    allRows(`SELECT COUNT(*) AS n FROM accounts`)[0]?.n ?? 0,
  )
  return ACCOUNT_COLORS[n % ACCOUNT_COLORS.length]
}

export function getAccount(id: string): Account | null {
  const row = oneRow(`SELECT * FROM accounts WHERE id = :id`, { ':id': id })
  return row ? mapAccount(row) : null
}

export function createAccount(name: string, notes = ''): Account {
  const db = getDatabase()
  const id = uuid()
  const created_at = nowIso()
  const color = nextAccountColor()
  db.run(
    `INSERT INTO accounts (id, name, active, notes, color, created_at) VALUES (:id, :name, 1, :notes, :color, :created_at)`,
    {
      ':id': id,
      ':name': name.trim(),
      ':notes': notes,
      ':color': color,
      ':created_at': created_at,
    },
  )
  persistDatabase()
  return getAccount(id)!
}

export function updateAccount(
  id: string,
  patch: Partial<Pick<Account, 'name' | 'notes' | 'active' | 'color'>>,
): Account {
  const current = getAccount(id)
  if (!current) throw new Error(tr('Account not found'))
  const next = { ...current, ...patch }
  const db = getDatabase()
  db.run(
    `UPDATE accounts SET name = :name, notes = :notes, active = :active, color = :color WHERE id = :id`,
    {
      ':id': id,
      ':name': next.name,
      ':notes': next.notes,
      ':active': next.active ? 1 : 0,
      ':color': next.color,
    },
  )
  persistDatabase()
  return getAccount(id)!
}

/** Delete an account. Its projects stay, without an account. */
export function deleteAccount(id: string): void {
  if (!getAccount(id)) throw new Error(tr('Account not found'))
  getDatabase().run(`DELETE FROM accounts WHERE id = :id`, { ':id': id })
  persistDatabase()
}
