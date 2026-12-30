import type { NavSelection } from '../db/types'
import { defaultPagePref } from './appPrefs'
import { pageExists } from './navLabel'
import { pref } from './pref'
import { getActiveVaultId } from '../vault/registry'

/**
 * “Open at start: Last page” — the last page visited, remembered per vault.
 * App Settings, Vault settings, Properties and similar screens are never
 * remembered: the app reopens on the page you were last *working* on.
 */
const PLAIN = new Set<NavSelection['kind']>([
  'home',
  'pickup',
  'pipeline',
  'calendar',
  'timeline',
  'notes',
  'books',
  'progress',
  'accounts',
  'documents',
  'projects',
  'archive',
])

/** What to remember for a selection, or null when it must not be saved. */
function lastPageOf(sel: NavSelection): NavSelection | null {
  if (PLAIN.has(sel.kind)) return { kind: sel.kind } as NavSelection
  switch (sel.kind) {
    case 'knowledge':
    case 'project':
    case 'topic':
    case 'item':
    case 'account':
      return { kind: sel.kind, id: sel.id }
    // Detail pages without their own start page: reopen their list.
    case 'note':
      return { kind: 'notes' }
    case 'manuals':
    case 'book':
    case 'book-page':
      return { kind: 'books' }
    case 'progress-report':
      return { kind: 'progress' }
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

/** Remember a page as the last one of the open vault. */
export function rememberPage(sel: NavSelection): void {
  const page = lastPageOf(sel)
  if (page) pagePref(getActiveVaultId()).save(page)
}

/** The page the open vault starts on: the one chosen in Settings, or the last one. */
export function startPage(): NavSelection {
  const choice = defaultPagePref.load()
  if (choice !== 'last') return { kind: choice }
  const last = pagePref(getActiveVaultId()).load()
  return last && pageExists(last) ? last : { kind: 'pickup' }
}
