/**
 * The name of the owner of the vault, for the team dashboard. The table can hold
 * colleagues too, from when work could be assigned: they stay as they are.
 */
import { insertRow, oneRow, updateRow } from './rows'

const readMe = () =>
  oneRow<{ id: string; name: string }>(`SELECT id, name FROM people WHERE is_me = 1`)

export const getMyName = (): string => readMe()?.name ?? ''

/** An empty one is not saved: the old one stays. */
export function saveMyName(text: string): void {
  const name = text.trim()
  const me = readMe()
  if (!name || name === me?.name) return
  if (me) updateRow('people', me.id, { name })
  else insertRow('people', { name, is_me: true })
}
