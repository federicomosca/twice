/** Accounts: the clients that projects belong to. */
import { tr } from '../lib/i18n/tr'
import { allRows, countRows, deleteRow, insertRow, nowIso, oneRow, updateRow } from './rows'
import { ACCOUNT_COLORS, type Account } from './types'

const mapAccount = (row: Account): Account => ({ ...row, active: Boolean(row.active) })

export function listAccounts(): Account[] {
  return allRows<Account>(`SELECT * FROM accounts ORDER BY name COLLATE NOCASE`).map(mapAccount)
}

export function getAccount(id: string): Account | null {
  const row = oneRow<Account>(`SELECT * FROM accounts WHERE id = :id`, { id })
  return row && mapAccount(row)
}

/**
 * Why an account cannot have this name, or null: two cannot share one.
 * `except` is the account being renamed.
 */
export function accountNameError(name: string, except = ''): string | null {
  const values = { name: name.trim(), except }
  return countRows('accounts WHERE name = :name AND id <> :except', values) > 0
    ? tr('There is already an account called “{0}”.', values.name)
    : null
}

export function createAccount(name: string, notes = ''): Account {
  const id = insertRow('accounts', {
    name: name.trim(),
    notes,
    color: ACCOUNT_COLORS[countRows('accounts') % ACCOUNT_COLORS.length],
    created_at: nowIso(),
  })
  return getAccount(id)!
}

export function updateAccount(
  id: string,
  patch: Partial<Pick<Account, 'name' | 'notes' | 'active' | 'color'>>,
): void {
  updateRow('accounts', id, patch)
}

/** Delete an account. Its projects stay, without an account. */
export function deleteAccount(id: string): void {
  deleteRow('accounts', id)
}
