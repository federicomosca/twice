import type { NavSelection } from '../db/types'
import { getAccount } from '../db/accounts'
import { getItem } from '../db/items'
import { getProject } from '../db/projects'
import { getTema } from '../db/topics'

/**
 * “Open at start: Last page” — the last page visited, remembered per vault.
 * App Settings, Vault settings, Properties and similar screens are never
 * remembered: the app reopens on the page you were last *working* on.
 */
const key = (workspaceId: string) => `twice.lastPage.v1.${workspaceId}`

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

export function saveLastPage(workspaceId: string, sel: NavSelection): void {
  const page = lastPageOf(sel)
  if (!page) return
  try {
    localStorage.setItem(key(workspaceId), JSON.stringify(page))
  } catch {
    /* ignore */
  }
}

/** The remembered page, or null when none / it no longer exists. */
export function loadLastPage(workspaceId: string): NavSelection | null {
  try {
    const raw = localStorage.getItem(key(workspaceId))
    if (!raw) return null
    const sel = JSON.parse(raw) as NavSelection
    const page = lastPageOf(sel)
    if (!page) return null
    if ('id' in page) {
      const exists =
        page.kind === 'project'
          ? getProject(page.id)
          : page.kind === 'tema'
            ? getTema(page.id)
            : page.kind === 'item'
              ? getItem(page.id)
              : getAccount(page.id)
      if (!exists) return null
    }
    return page
  } catch {
    return null
  }
}
