import type { NavSelection } from '../db/types'
import { getAccount } from '../db/accounts'
import { getItem } from '../db/items'
import { getProject } from '../db/projects'
import { getTema } from '../db/topics'
import { pref } from './pref'

/**
 * “Open at start: Last page” — the last page visited, remembered per vault.
 * App Settings, Vault settings, Properties and similar screens are never
 * remembered: the app reopens on the page you were last *working* on.
 */
const PLAIN = new Set<NavSelection['kind']>([
  'home',
  'schematic',
  'pipeline',
  'calendar',
  'timeline',
  'notes',
  'lessons',
  'sals',
  'accounts',
  'documents',
  'projects',
  'archive',
])

/** What to remember for a selection, or null when it must not be saved. */
function lastPageOf(sel: NavSelection): NavSelection | null {
  if (PLAIN.has(sel.kind)) return { kind: sel.kind } as NavSelection
  switch (sel.kind) {
    case 'manual':
    case 'project':
    case 'tema':
    case 'item':
    case 'account':
      return { kind: sel.kind, id: sel.id }
    // Detail pages without their own start page: reopen their list.
    case 'note':
      return { kind: 'notes' }
    case 'lesson':
      return { kind: 'lessons' }
    case 'sal':
      return { kind: 'sals' }
    default:
      return null
  }
}

const pagePref = (vaultId: string) =>
  pref<NavSelection | null>(
    `twice.lastPage.v1.${vaultId}`,
    (stored) => (stored ? lastPageOf(JSON.parse(stored) as NavSelection) : null),
    JSON.stringify,
  )

export function saveLastPage(vaultId: string, sel: NavSelection): void {
  const page = lastPageOf(sel)
  if (page) pagePref(vaultId).save(page)
}

function exists(page: NavSelection): boolean {
  switch (page.kind) {
    case 'manual':
    case 'project':
      return getProject(page.id) !== null
    case 'tema':
      return getTema(page.id) !== null
    case 'item':
      return getItem(page.id) !== null
    case 'account':
      return getAccount(page.id) !== null
    default:
      return true
  }
}

/** The remembered page, or null when none / it no longer exists. */
export function loadLastPage(vaultId: string): NavSelection | null {
  const page = pagePref(vaultId).load()
  return page && exists(page) ? page : null
}
