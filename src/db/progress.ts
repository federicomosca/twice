/** Progress (“SAL” in Italian): one report a day, with a tile for each project. */
import { formatLocalDay } from '../lib/formatDate'
import { phaseColumns, phaseOf, type ProgressPhase } from '../lib/progressPhase'
import { allRows, deleteRow, insertRow, nowIso, oneRow, updateRow } from './rows'
import { ACCOUNT_COLORS, type ProgressEntry, type ProgressReport } from './types'

export function listProgressReports(): ProgressReport[] {
  return allRows(`SELECT * FROM progress_reports ORDER BY day DESC`)
}

export function getProgressReport(id: string): ProgressReport | null {
  return oneRow(`SELECT * FROM progress_reports WHERE id = :id`, { id })
}

export function deleteProgressReport(id: string): void {
  deleteRow('progress_reports', id)
}

/** The one of today. A new one starts from the tiles of the last, when `copied`. */
export function startTodayProgress(): { id: string; created: boolean; copied: boolean } {
  const day = formatLocalDay()
  const before = listProgressReports()
  const today = before.find((report) => report.day === day)
  if (today) return { id: today.id, created: false, copied: false }

  const now = nowIso()
  const id = insertRow('progress_reports', {
    day,
    title: `${day} Progress`,
    created_at: now,
    updated_at: now,
  })
  // An empty one says nothing about the work: go back to the last with something in it.
  const tiles = before
    .filter((report) => report.day < day)
    .map((report) => listProgressEntries(report.id))
    .find((entries) => entries.some((e) => e.hot || e.phase || e.notes.trim()))
  tiles?.forEach((tile) => addProgressEntry(id, tile))
  return { id, created: true, copied: tiles !== undefined }
}

/* ---------- Tiles ---------- */

export function listProgressEntries(reportId: string): ProgressEntry[] {
  return allRows<ProgressEntry & Record<ProgressPhase, number>>(
    `SELECT e.* FROM progress_entries e JOIN projects p ON p.id = e.project_id
     WHERE e.progress_report_id = :reportId AND p.archived = 0
     ORDER BY e.hot DESC, e.sort_order, e.id`,
    { reportId },
  ).map((row) => ({ ...row, hot: Boolean(row.hot), phase: phaseOf(row) }))
}

function addProgressEntry(
  progress_report_id: string,
  { project_id, hot, phase, notes, color, sort_order }: Omit<ProgressEntry, 'id'>,
): void {
  insertRow('progress_entries', {
    progress_report_id,
    project_id,
    hot,
    ...phaseColumns(phase),
    notes,
    color,
    sort_order,
  })
}

/** The tiles of a Progress, once every project that is not archived has its own. */
export function syncProgressEntries(reportId: string): ProgressEntry[] {
  const entries = listProgressEntries(reportId)
  const missing = allRows<{ project_id: string; hot: number; color: string | null }>(
    `SELECT p.id AS project_id, p.hot, a.color FROM projects p
     LEFT JOIN accounts a ON a.id = p.account_id
     WHERE p.archived = 0 AND NOT EXISTS (
       SELECT 1 FROM progress_entries e
       WHERE e.progress_report_id = :reportId AND e.project_id = p.id
     )
     ORDER BY a.id IS NULL, a.name COLLATE NOCASE, a.id, p.name COLLATE NOCASE`,
    { reportId },
  )
  if (missing.length === 0) return entries
  missing.forEach(({ project_id, hot, color }, i) =>
    addProgressEntry(reportId, {
      project_id,
      hot: Boolean(hot),
      phase: null,
      notes: '',
      color: color ?? ACCOUNT_COLORS[i % ACCOUNT_COLORS.length],
      sort_order: entries.length + i,
    }),
  )
  return listProgressEntries(reportId)
}

export function updateProgressEntry(
  id: string,
  { phase, notes }: Partial<Pick<ProgressEntry, 'phase' | 'notes'>>,
): void {
  updateRow('progress_entries', id, {
    notes,
    ...(phase !== undefined && phaseColumns(phase)),
  })
}
