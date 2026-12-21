import { getActiveWorkspaceId } from './workspaces'

/**
 * A free timer (not yet tied to an item). `time_entries` needs an item or a
 * Tema, so the running timer lives here until it is saved onto an item.
 * One record is created on save: first start → start + tracked time.
 */
export type DraftTimer = {
  /** First start (UTC, `YYYY-MM-DDTHH:MM:SS` like time entries). */
  startedAt: string
  /** Closed running segments, in ms. */
  accumulatedMs: number
  /** Start of the current running segment; null while paused. */
  runningSince: string | null
  /** Item chosen while tracking (optional): saving then needs no picker. */
  itemId: string | null
}

const CHANGE_EVENT = 'twice:draft-timer-change'

function keyFor(workspaceId: string): string {
  return `twice.draftTimer.v1.${workspaceId}`
}

export function isoNow(): string {
  return new Date().toISOString().slice(0, 19)
}

function parseMs(iso: string): number {
  const withZ = /Z$|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`
  const t = Date.parse(withZ)
  return Number.isFinite(t) ? t : Date.now()
}

export function loadDraft(workspaceId = getActiveWorkspaceId()): DraftTimer | null {
  try {
    const raw = localStorage.getItem(keyFor(workspaceId))
    if (!raw) return null
    const o = JSON.parse(raw) as Partial<DraftTimer>
    if (typeof o.startedAt !== 'string' || !o.startedAt) return null
    return {
      startedAt: o.startedAt,
      accumulatedMs: Math.max(0, Number(o.accumulatedMs) || 0),
      runningSince: typeof o.runningSince === 'string' ? o.runningSince : null,
      itemId: typeof o.itemId === 'string' && o.itemId ? o.itemId : null,
    }
  } catch {
    return null
  }
}

function write(draft: DraftTimer | null, workspaceId = getActiveWorkspaceId()): void {
  try {
    if (draft) localStorage.setItem(keyFor(workspaceId), JSON.stringify(draft))
    else localStorage.removeItem(keyFor(workspaceId))
  } catch {
    /* ignore quota / private mode */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }
}

export function onDraftChange(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener)
  return () => window.removeEventListener(CHANGE_EVENT, listener)
}

export function draftElapsedMs(draft: DraftTimer, now = Date.now()): number {
  const live = draft.runningSince ? Math.max(0, now - parseMs(draft.runningSince)) : 0
  return draft.accumulatedMs + live
}

export function isDraftRunning(): boolean {
  return Boolean(loadDraft()?.runningSince)
}

export function startDraft(): DraftTimer {
  const now = isoNow()
  const draft: DraftTimer = { startedAt: now, accumulatedMs: 0, runningSince: now, itemId: null }
  write(draft)
  return draft
}

export function pauseDraft(): DraftTimer | null {
  const d = loadDraft()
  if (!d || !d.runningSince) return d
  const next = { ...d, accumulatedMs: draftElapsedMs(d), runningSince: null }
  write(next)
  return next
}

export function resumeDraft(): DraftTimer | null {
  const d = loadDraft()
  if (!d || d.runningSince) return d
  const next = { ...d, runningSince: isoNow() }
  write(next)
  return next
}

export function setDraftItem(itemId: string | null): void {
  const d = loadDraft()
  if (d) write({ ...d, itemId })
}

export function clearDraft(): void {
  write(null)
}

/** Record fields for saving: one span from the first start, as long as the tracked time. */
export function draftRecordFields(draft: DraftTimer): {
  started_at: string
  ended_at: string
} {
  const start = parseMs(draft.startedAt)
  const end = start + draftElapsedMs(draft)
  return {
    started_at: draft.startedAt,
    ended_at: new Date(end).toISOString().slice(0, 19),
  }
}

// ——— A linked timer is about to start while a free one is open ———

type ConflictResolver = (proceed: () => void) => void
let resolver: ConflictResolver | null = null

export function registerDraftConflictResolver(fn: ConflictResolver | null): void {
  resolver = fn
}

/**
 * Run `proceed` now, or — when a free timer is open — only after the user
 * has saved it onto an item or discarded it (see ShellTimer).
 */
export function guardDraft(proceed: () => void): void {
  if (!loadDraft() || !resolver) {
    proceed()
    return
  }
  resolver(proceed)
}
