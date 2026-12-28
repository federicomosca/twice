import type { NavSelection } from '../db/types'

/** Top-level pages that can open on app start (no entity id required). */
export type DefaultPageKind =
  /** Reopen the last page visited (see lastPagePref). */
  | 'last'
  | 'home'
  | 'schematic'
  | 'pipeline'
  | 'sals'
  | 'notes'
  | 'timeline'
  | 'lessons'
  | 'calendar'
  | 'accounts'
  | 'documents'
  | 'projects'
  | 'workspaces'
  | 'settings'

const KEY = 'twice.defaultPage.v1'

const ALLOWED = new Set<DefaultPageKind>([
  'last',
  'home',
  'schematic',
  'pipeline',
  'sals',
  'notes',
  'timeline',
  'lessons',
  'calendar',
  'accounts',
  'documents',
  'projects',
  'workspaces',
  'settings',
])

/** Default open page — Pickup when unset. */
export function loadDefaultPagePref(): DefaultPageKind {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw && ALLOWED.has(raw as DefaultPageKind)) {
      return raw as DefaultPageKind
    }
  } catch {
    /* ignore */
  }
  return 'schematic'
}

export function saveDefaultPagePref(page: DefaultPageKind): void {
  try {
    localStorage.setItem(KEY, page)
  } catch {
    /* ignore */
  }
}

/** Nav selection for the configured default page. */
export function defaultPageSelection(
  page: DefaultPageKind = loadDefaultPagePref(),
): NavSelection {
  return { kind: page === 'last' ? 'schematic' : page }
}
