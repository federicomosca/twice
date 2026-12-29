/** The Progress page (tables `sals` and `sal_entries`): one day, one tile per project. */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { tr } from '../lib/i18n/tr'
import { mergeSalPhasePatch, resolveSalPhase, salPhaseFlags } from '../lib/salPhase'
import { getDatabase, persistDatabase } from './client'
import { listTree, listUnassignedTreeProjects } from './projects'
import { allRows, bool, nowIso } from './rows'
import { ACCOUNT_COLORS, type Sal, type SalEntry, type TreeProject } from './types'

function mapSal(r: Record<string, SqlValue>): Sal {
  return {
    id: String(r.id),
    day: String(r.day),
    // Stored as “… SAL” or “… Progress”; shown in the UI language.
    title: String(r.title).replace(/ (SAL|Progress)$/, ` ${tr('Progress')}`),
    body: String(r.body ?? ''),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

export function listSals(): Sal[] {
  return allRows(`SELECT * FROM sals ORDER BY day DESC`).map(mapSal)
}

export function getSal(id: string): Sal | null {
  const rows = allRows(`SELECT * FROM sals WHERE id = :id`, { ':id': id })
  return rows[0] ? mapSal(rows[0]) : null
}

function getSalForDay(day: string): Sal | null {
  const rows = allRows(`SELECT * FROM sals WHERE day = :day`, { ':day': day })
  return rows[0] ? mapSal(rows[0]) : null
}

export function todayLocalDay(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function salEntryHasContent(entry: SalEntry): boolean {
  return (
    entry.hot ||
    entry.think ||
    entry.developments ||
    entry.uat ||
    entry.in_production ||
    Boolean(entry.notes.trim())
  )
}

function salHasContent(salId: string, body = ''): boolean {
  if (body.trim()) return true
  return listSalEntries(salId).some(salEntryHasContent)
}

/**
 * Prefer the latest prior SAL that actually has notes/flags/body.
 * Skips empty auto-created shells (e.g. Dec 3 empty) so Dec 2 content carries to today.
 */
function getLatestSalBeforeWithContent(day: string): Sal | null {
  const rows = allRows(
    `SELECT * FROM sals
     WHERE substr(day, 1, 10) < :day
     ORDER BY day DESC, created_at DESC`,
    { ':day': day },
  ).map(mapSal)
  for (const sal of rows) {
    if (salHasContent(sal.id, sal.body)) return sal
  }
  return rows[0] ?? null
}

type SalTile = Omit<SalEntry, 'id' | 'sal_id'>

const tileParams = (tile: SalTile) => ({
  ':hot': Number(tile.hot),
  ':think': Number(tile.think),
  ':developments': Number(tile.developments),
  ':uat': Number(tile.uat),
  ':in_production': Number(tile.in_production),
  ':notes': tile.notes,
  ':color': tile.color,
  ':sort_order': tile.sort_order,
})

function insertSalEntry(salId: string, tile: SalTile): void {
  getDatabase().run(
    `INSERT INTO sal_entries (
       id, sal_id, project_id, hot, think, developments, uat, in_production, notes, color, sort_order
     ) VALUES (
       :id, :sal_id, :project_id,
       :hot, :think, :developments, :uat, :in_production, :notes, :color, :sort_order
     )`,
    { ':id': uuid(), ':sal_id': salId, ':project_id': tile.project_id, ...tileParams(tile) },
  )
}

function writeSalEntry(entry: SalEntry): void {
  getDatabase().run(
    `UPDATE sal_entries SET
       hot = :hot, think = :think, developments = :developments, uat = :uat,
       in_production = :in_production, closed = 0,
       notes = :notes, color = :color, sort_order = :sort_order
     WHERE id = :id`,
    { ':id': entry.id, ...tileParams(entry) },
  )
}

/**
 * Copy tiles from a previous SAL onto a new one (statuses, notes, colors, order).
 * Skips projects that no longer exist; syncSalEntries fills any new projects after.
 */
function cloneSalEntriesFrom(
  sourceSalId: string,
  targetSalId: string,
): number {
  const source = listSalEntries(sourceSalId)
  if (source.length === 0) return 0
  const liveProjectIds = new Set(
    allRows(`SELECT id FROM projects WHERE archived = 0`).map((r) =>
      String(r.id),
    ),
  )
  const existing = new Set(
    listSalEntries(targetSalId).map((e) => e.project_id),
  )
  let cloned = 0
  for (const entry of source) {
    if (!liveProjectIds.has(entry.project_id)) continue
    if (existing.has(entry.project_id)) continue
    insertSalEntry(targetSalId, entry)
    cloned += 1
  }
  return cloned
}

/**
 * Fill blank tiles / empty body on target from source (does not overwrite user edits).
 * Field-wise: only copies notes/flags that are empty/false on the target.
 * Returns how many tiles were inserted or updated (+1 if body filled).
 */
function carryForwardSalContent(
  sourceSalId: string,
  targetSalId: string,
): number {
  const sourceSal = getSal(sourceSalId)
  const targetSal = getSal(targetSalId)
  if (!sourceSal || !targetSal) return 0

  let changed = 0
  if (!targetSal.body.trim() && sourceSal.body.trim()) {
    const db = getDatabase()
    const updated_at = nowIso()
    db.run(
      `UPDATE sals SET body = :body, updated_at = :updated_at WHERE id = :id`,
      {
        ':id': targetSalId,
        ':body': sourceSal.body,
        ':updated_at': updated_at,
      },
    )
    changed += 1
  }

  changed += cloneSalEntriesFrom(sourceSalId, targetSalId)

  const sourceByProject = new Map(
    listSalEntries(sourceSalId).map((e) => [e.project_id, e]),
  )
  for (const dest of listSalEntries(targetSalId)) {
    const src = sourceByProject.get(dest.project_id)
    if (!src || !salEntryHasContent(src)) continue

    const mergedPhase = resolveSalPhase({
      think: dest.think || src.think,
      developments: dest.developments || src.developments,
      uat: dest.uat || src.uat,
      in_production: dest.in_production || src.in_production,
    })
    const next = {
      ...dest,
      ...salPhaseFlags(mergedPhase),
      hot: dest.hot || src.hot,
      notes: dest.notes.trim() ? dest.notes : src.notes,
    }
    const same =
      next.hot === dest.hot &&
      next.think === dest.think &&
      next.developments === dest.developments &&
      next.uat === dest.uat &&
      next.in_production === dest.in_production &&
      next.notes === dest.notes
    if (same) continue

    writeSalEntry(next)
    changed += 1
  }
  return changed
}

/** Create today's SAL only if missing; otherwise return the existing one. */
export function getOrCreateTodaySal(): {
  sal: Sal
  created: boolean
  prefilled: boolean
} {
  const day = todayLocalDay()
  const previous = getLatestSalBeforeWithContent(day)
  const existing = getSalForDay(day)
  if (existing) {
    // Repair incomplete today shells that skipped a contentful prior SAL.
    let prefilled = false
    if (previous) {
      prefilled = carryForwardSalContent(previous.id, existing.id) > 0
    }
    syncSalEntries(existing.id)
    persistDatabase()
    return { sal: getSal(existing.id)!, created: false, prefilled }
  }

  const id = uuid()
  const created_at = nowIso()
  const title = `${day} Progress`
  getDatabase().run(
    `INSERT INTO sals (id, day, title, body, created_at, updated_at)
     VALUES (:id, :day, :title, :body, :created_at, :updated_at)`,
    {
      ':id': id,
      ':day': day,
      ':title': title,
      ':body': previous?.body ?? '',
      ':created_at': created_at,
      ':updated_at': created_at,
    },
  )
  // Prefill tiles from the latest contentful prior SAL (Obsidian-style).
  let prefilled = false
  if (previous) {
    prefilled = carryForwardSalContent(previous.id, id) > 0 || Boolean(previous.body)
  }
  // Add any projects that did not exist on the previous SAL.
  syncSalEntries(id)
  persistDatabase()
  return { sal: getSal(id)!, created: true, prefilled }
}

/** Delete a SAL day row (cascades sal_entries). */
export function deleteSal(id: string): void {
  if (!getSal(id)) throw new Error(tr('Progress not found'))
  getDatabase().run(`DELETE FROM sals WHERE id = :id`, { ':id': id })
  persistDatabase()
}

function mapSalEntry(r: Record<string, SqlValue>): SalEntry {
  const phase = salPhaseFlags(
    resolveSalPhase({
      think: bool(Number(r.think ?? 0)),
      developments: bool(Number(r.developments)),
      uat: bool(Number(r.uat)),
      in_production: bool(Number(r.in_production)),
    }),
  )
  return {
    id: String(r.id),
    sal_id: String(r.sal_id),
    project_id: String(r.project_id),
    hot: bool(Number(r.hot)),
    think: phase.think,
    developments: phase.developments,
    uat: phase.uat,
    in_production: phase.in_production,
    notes: String(r.notes ?? ''),
    color: String(r.color || ACCOUNT_COLORS[0]),
    sort_order: Number(r.sort_order ?? 0),
  }
}

export function listSalEntries(salId: string): SalEntry[] {
  return allRows(
    `SELECT e.* FROM sal_entries e
     INNER JOIN projects p ON p.id = e.project_id
     WHERE e.sal_id = :sal_id AND p.archived = 0
     ORDER BY e.hot DESC, e.sort_order ASC, e.id ASC`,
    { ':sal_id': salId },
  ).map(mapSalEntry)
}

/** Ensure every project has a SAL tile entry (Obsidian layout). */
export function syncSalEntries(salId: string): SalEntry[] {
  const existing = listSalEntries(salId)
  const byProject = new Map(existing.map((e) => [e.project_id, e]))
  const tree = listTree()
  const unassigned = listUnassignedTreeProjects()
  let order = existing.length
  let i = 0
  const ensure = (project: TreeProject, colorHint?: string) => {
    if (byProject.has(project.id)) return
    const color =
      colorHint || ACCOUNT_COLORS[i % ACCOUNT_COLORS.length]
    i += 1
    insertSalEntry(salId, {
      project_id: project.id,
      hot: project.hot,
      think: false,
      developments: false,
      uat: false,
      in_production: false,
      notes: '',
      color,
      sort_order: order++,
    })
  }
  for (const account of tree) {
    for (const project of account.projects) {
      ensure(project, account.color)
    }
  }
  for (const project of unassigned) {
    ensure(project)
  }
  persistDatabase()
  return listSalEntries(salId)
}

export function updateSalEntry(
  id: string,
  patch: Partial<
    Pick<
      SalEntry,
      | 'hot'
      | 'think'
      | 'developments'
      | 'uat'
      | 'in_production'
      | 'notes'
      | 'color'
      | 'sort_order'
    >
  >,
): SalEntry {
  const rows = allRows(`SELECT * FROM sal_entries WHERE id = :id`, { ':id': id })
  if (!rows[0]) throw new Error(tr('Progress entry not found'))
  const current = mapSalEntry(rows[0])
  const phaseTouched =
    'think' in patch ||
    'developments' in patch ||
    'uat' in patch ||
    'in_production' in patch
  const phaseFlags = phaseTouched
    ? mergeSalPhasePatch(current, patch)
    : salPhaseFlags(resolveSalPhase(current))
  const next = { ...current, ...patch, ...phaseFlags }
  writeSalEntry(next)
  persistDatabase()
  const updated = allRows(`SELECT * FROM sal_entries WHERE id = :id`, { ':id': id })
  return mapSalEntry(updated[0]!)
}
