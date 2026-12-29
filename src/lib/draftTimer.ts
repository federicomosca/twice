import { jsonPref, withDefaults } from './pref'
import { getActiveWorkspaceId } from './workspaces'
import { nowIso, storedTimeMs, toStoredIso } from './formatDate'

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

const draftPref = (vaultId: string) =>
  jsonPref<DraftTimer>(`twice.draftTimer.v1.${vaultId}`, (stored) =>
    withDefaults({ startedAt: '', accumulatedMs: 0, runningSince: null, itemId: null }, stored),
  )

const listeners = new Set<() => void>()

/** Called when the free timer changes. Returns how to stop. */
export function onDraftChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function loadDraft(vaultId = getActiveWorkspaceId()): DraftTimer | null {
  const draft = draftPref(vaultId).load()
  return draft.startedAt ? draft : null
}

function write(draft: DraftTimer | null): void {
  const saved = draftPref(getActiveWorkspaceId())
  saved.save(draft ?? { ...saved.load(), startedAt: '' })
  for (const listener of listeners) listener()
}

export function draftElapsedMs(draft: DraftTimer, now = Date.now()): number {
  const live = draft.runningSince ? Math.max(0, now - storedTimeMs(draft.runningSince)) : 0
  return draft.accumulatedMs + live
}

export function isDraftRunning(): boolean {
  return Boolean(loadDraft()?.runningSince)
}

export function startDraft(): DraftTimer {
  const now = nowIso()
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
  const next = { ...d, runningSince: nowIso() }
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
  const start = storedTimeMs(draft.startedAt)
  const end = start + draftElapsedMs(draft)
  return {
    started_at: draft.startedAt,
    ended_at: toStoredIso(new Date(end)),
  }
}

/* ---------- A linked timer is about to start while a free one is open ---------- */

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
