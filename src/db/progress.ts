/** The Progress page (tables `progress_reports` and `progress_entries`): one day, one tile per project. */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { tr } from '../lib/i18n/tr'
import { mergeProgressPhasePatch, resolveProgressPhase, progressPhaseFlags } from '../lib/progressPhase'
import { getDatabase, persistDatabase } from './client'
import { allRows, bool, nowIso } from './rows'
import { ACCOUNT_COLORS, type ProgressReport, type ProgressEntry } from './types'

function mapProgressReport(r: Record<string, SqlValue>): ProgressReport {
  return {
    id: String(r.id),
    day: String(r.day),
    // Stored as “… Progress” or “… Progress”; shown in the UI language.
    title: String(r.title).replace(/ (Progress|Progress)$/, ` ${tr('Progress')}`),
    body: String(r.body ?? ''),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

export function listProgressReports(): ProgressReport[] {
  return allRows(`SELECT * FROM progress_reports ORDER BY day DESC`).map(mapProgressReport)
}

export function getProgressReport(id: string): ProgressReport | null {
  const rows = allRows(`SELECT * FROM progress_reports WHERE id = :id`, { ':id': id })
  return rows[0] ? mapProgressReport(rows[0]) : null
}

function getProgressForDay(day: string): ProgressReport | null {
  const rows = allRows(`SELECT * FROM progress_reports WHERE day = :day`, { ':day': day })
  return rows[0] ? mapProgressReport(rows[0]) : null
}

export function todayLocalDay(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function progressEntryHasContent(entry: ProgressEntry): boolean {
  return (
    entry.hot ||
    entry.think ||
    entry.developments ||
    entry.uat ||
    entry.in_production ||
    Boolean(entry.notes.trim())
  )
}

function progressHasContent(reportId: string, body = ''): boolean {
  if (body.trim()) return true
  return listProgressEntries(reportId).some(progressEntryHasContent)
}

/**
 * Prefer the latest prior Progress that actually has notes/flags/body.
 * Skips empty auto-created shells (e.g. Dec 3 empty) so Dec 2 content carries to today.
 */
function getLatestProgressBeforeWithContent(day: string): ProgressReport | null {
  const rows = allRows(
    `SELECT * FROM progress_reports
     WHERE substr(day, 1, 10) < :day
     ORDER BY day DESC, created_at DESC`,
    { ':day': day },
  ).map(mapProgressReport)
  for (const report of rows) {
    if (progressHasContent(report.id, report.body)) return report
  }
  return rows[0] ?? null
}

type ProgressTile = Omit<ProgressEntry, 'id' | 'progress_report_id'>

const tileParams = (tile: ProgressTile) => ({
  ':hot': Number(tile.hot),
  ':think': Number(tile.think),
  ':developments': Number(tile.developments),
  ':uat': Number(tile.uat),
  ':in_production': Number(tile.in_production),
  ':notes': tile.notes,
  ':color': tile.color,
  ':sort_order': tile.sort_order,
})

function insertProgressEntry(reportId: string, tile: ProgressTile): void {
  getDatabase().run(
    `INSERT INTO progress_entries (
       id, progress_report_id, project_id, hot, think, developments, uat, in_production, notes, color, sort_order
     ) VALUES (
       :id, :progress_report_id, :project_id,
       :hot, :think, :developments, :uat, :in_production, :notes, :color, :sort_order
     )`,
    { ':id': uuid(), ':progress_report_id': reportId, ':project_id': tile.project_id, ...tileParams(tile) },
  )
}

function writeProgressEntry(entry: ProgressEntry): void {
  getDatabase().run(
    `UPDATE progress_entries SET
       hot = :hot, think = :think, developments = :developments, uat = :uat,
       in_production = :in_production, closed = 0,
       notes = :notes, color = :color, sort_order = :sort_order
     WHERE id = :id`,
    { ':id': entry.id, ...tileParams(entry) },
  )
}

/**
 * Copy tiles from a previous Progress onto a new one (statuses, notes, colors, order).
 * Skips projects that no longer exist; syncProgressEntries fills any new projects after.
 */
function cloneProgressEntriesFrom(
  sourceReportId: string,
  targetReportId: string,
): number {
  const source = listProgressEntries(sourceReportId)
  if (source.length === 0) return 0
  const liveProjectIds = new Set(
    allRows(`SELECT id FROM projects WHERE archived = 0`).map((r) =>
      String(r.id),
    ),
  )
  const existing = new Set(
    listProgressEntries(targetReportId).map((e) => e.project_id),
  )
  let cloned = 0
  for (const entry of source) {
    if (!liveProjectIds.has(entry.project_id)) continue
    if (existing.has(entry.project_id)) continue
    insertProgressEntry(targetReportId, entry)
    cloned += 1
  }
  return cloned
}

/**
 * Fill blank tiles / empty body on target from source (does not overwrite user edits).
 * Field-wise: only copies notes/flags that are empty/false on the target.
 * Returns how many tiles were inserted or updated (+1 if body filled).
 */
function carryForwardProgress(
  sourceReportId: string,
  targetReportId: string,
): number {
  const sourceReport = getProgressReport(sourceReportId)
  const targetReport = getProgressReport(targetReportId)
  if (!sourceReport || !targetReport) return 0

  let changed = 0
  if (!targetReport.body.trim() && sourceReport.body.trim()) {
    const db = getDatabase()
    const updated_at = nowIso()
    db.run(
      `UPDATE progress_reports SET body = :body, updated_at = :updated_at WHERE id = :id`,
      {
        ':id': targetReportId,
        ':body': sourceReport.body,
        ':updated_at': updated_at,
      },
    )
    changed += 1
  }

  changed += cloneProgressEntriesFrom(sourceReportId, targetReportId)

  const sourceByProject = new Map(
    listProgressEntries(sourceReportId).map((e) => [e.project_id, e]),
  )
  for (const dest of listProgressEntries(targetReportId)) {
    const src = sourceByProject.get(dest.project_id)
    if (!src || !progressEntryHasContent(src)) continue

    const mergedPhase = resolveProgressPhase({
      think: dest.think || src.think,
      developments: dest.developments || src.developments,
      uat: dest.uat || src.uat,
      in_production: dest.in_production || src.in_production,
    })
    const next = {
      ...dest,
      ...progressPhaseFlags(mergedPhase),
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

    writeProgressEntry(next)
    changed += 1
  }
  return changed
}

/** Create today's Progress only if missing; otherwise return the existing one. */
export function getOrCreateTodayProgress(): {
  report: ProgressReport
  created: boolean
  prefilled: boolean
} {
  const day = todayLocalDay()
  const previous = getLatestProgressBeforeWithContent(day)
  const existing = getProgressForDay(day)
  if (existing) {
    // Repair incomplete today shells that skipped a contentful prior Progress.
    let prefilled = false
    if (previous) {
      prefilled = carryForwardProgress(previous.id, existing.id) > 0
    }
    syncProgressEntries(existing.id)
    persistDatabase()
    return { report: getProgressReport(existing.id)!, created: false, prefilled }
  }

  const id = uuid()
  const created_at = nowIso()
  const title = `${day} Progress`
  getDatabase().run(
    `INSERT INTO progress_reports (id, day, title, body, created_at, updated_at)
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
  // Prefill tiles from the latest contentful prior Progress (Obsidian-style).
  let prefilled = false
  if (previous) {
    prefilled = carryForwardProgress(previous.id, id) > 0 || Boolean(previous.body)
  }
  // Add any projects that did not exist on the previous Progress.
  syncProgressEntries(id)
  persistDatabase()
  return { report: getProgressReport(id)!, created: true, prefilled }
}

/** Delete a Progress day row (cascades progress_entries). */
export function deleteProgressReport(id: string): void {
  if (!getProgressReport(id)) throw new Error(tr('Progress not found'))
  getDatabase().run(`DELETE FROM progress_reports WHERE id = :id`, { ':id': id })
  persistDatabase()
}

function mapProgressEntry(r: Record<string, SqlValue>): ProgressEntry {
  const phase = progressPhaseFlags(
    resolveProgressPhase({
      think: bool(Number(r.think ?? 0)),
      developments: bool(Number(r.developments)),
      uat: bool(Number(r.uat)),
      in_production: bool(Number(r.in_production)),
    }),
  )
  return {
    id: String(r.id),
    progress_report_id: String(r.progress_report_id),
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

export function listProgressEntries(reportId: string): ProgressEntry[] {
  return allRows(
    `SELECT e.* FROM progress_entries e
     INNER JOIN projects p ON p.id = e.project_id
     WHERE e.progress_report_id = :progress_report_id AND p.archived = 0
     ORDER BY e.hot DESC, e.sort_order ASC, e.id ASC`,
    { ':progress_report_id': reportId },
  ).map(mapProgressEntry)
}

/** The tiles of a Progress, once every project that is not archived has its own. */
export function syncProgressEntries(reportId: string): ProgressEntry[] {
  const existing = listProgressEntries(reportId)
  const missing = allRows(
    `SELECT p.id, p.hot, a.color FROM projects p
     LEFT JOIN accounts a ON a.id = p.account_id
     WHERE p.archived = 0 AND NOT EXISTS (
       SELECT 1 FROM progress_entries e
       WHERE e.progress_report_id = :report AND e.project_id = p.id
     )
     ORDER BY a.id IS NULL, a.name COLLATE NOCASE, a.id, p.name COLLATE NOCASE`,
    { ':report': reportId },
  )
  if (missing.length === 0) return existing
  missing.forEach((project, i) =>
    insertProgressEntry(reportId, {
      project_id: String(project.id),
      hot: bool(Number(project.hot)),
      think: false,
      developments: false,
      uat: false,
      in_production: false,
      notes: '',
      color: String(project.color || ACCOUNT_COLORS[i % ACCOUNT_COLORS.length]),
      sort_order: existing.length + i,
    }),
  )
  persistDatabase()
  return listProgressEntries(reportId)
}

export function updateProgressEntry(
  id: string,
  patch: Partial<
    Pick<
      ProgressEntry,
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
): ProgressEntry {
  const rows = allRows(`SELECT * FROM progress_entries WHERE id = :id`, { ':id': id })
  if (!rows[0]) throw new Error(tr('Progress entry not found'))
  const current = mapProgressEntry(rows[0])
  const phaseTouched =
    'think' in patch ||
    'developments' in patch ||
    'uat' in patch ||
    'in_production' in patch
  const phaseFlags = phaseTouched
    ? mergeProgressPhasePatch(current, patch)
    : progressPhaseFlags(resolveProgressPhase(current))
  const next = { ...current, ...patch, ...phaseFlags }
  writeProgressEntry(next)
  persistDatabase()
  const updated = allRows(`SELECT * FROM progress_entries WHERE id = :id`, { ':id': id })
  return mapProgressEntry(updated[0]!)
}
