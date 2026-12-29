/**
 * The open vault: a SQLite database that sql.js keeps in memory. The queries in
 * `src/db` reach it with `getDatabase`. The files here put it there
 * (`openVault.ts`), save it (`saveVault.ts`) and protect it (`password.ts`).
 */
import type { Database } from 'sql.js'
import { tr } from '../lib/i18n/tr'

type OpenVault = {
  id: string
  database: Database
  /** First launch: nothing is saved until the user starts (see `startFirstVault`). */
  firstLaunch: boolean
}

let open: OpenVault | null = null

export const getOpenVault = (): OpenVault | null => open

/** Put a vault in place of the open one, which is closed; null while one waits for its password. */
export function setOpenVault(next: OpenVault | null): void {
  const before = open
  open = next
  before?.database.close()
}

function theVault(): OpenVault {
  if (!open) throw new Error(tr('Database not initialized'))
  return open
}

export const getDatabase = (): Database => theVault().database

export const currentVaultId = (): string => theVault().id
