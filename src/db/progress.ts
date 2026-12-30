/** Progress (“SAL” in Italian): one report a day, with a tile for each project. */
import { formatLocalDay } from '../lib/formatDate'
import { phaseColumns, phaseOf, type ProgressPhase } from '../lib/progressPhase'
import { allRows, deleteRow, insertRow, nowIso, oneRow, updateRow } from './rows'
import { TEXTS } from './texts'
import { ACCOUNT_COLORS, type ProgressEntry, type ProgressReport } from './types'

/** The history, the last day first: only the days when something changed. */
export function listProgressReports(): ProgressReport[] {
  const unchanged = unchangedReports()
  return allReports().filter((report) => !unchanged.has(report.id))
}

type SavedReport = ProgressReport & { body: string }

/** Every day in the vault, the last first. */
function allReports(): SavedReport[] {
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
  const today = oneRow<ProgressReport>(`SELECT * FROM progress_reports WHERE day = :day`, { day })
  if (today) return { id: today.id, created: false, copied: false }

  const unchanged = unchangedReports()
  const past = allReports().filter((report) => report.day < day)
  past.filter(({ id }) => unchanged.has(id)).forEach(({ id }) => deleteProgressReport(id))

  const now = nowIso()
  const id = insertRow('progress_reports', {
    day,
    title: `${day} Progress`,
    created_at: now,
    updated_at: now,
  })
  // An empty one says nothing about the work: go back to the last with something in it.
  const tiles = past
    .filter((report) => !unchanged.has(report.id))
    .map((report) => listProgressEntries(report.id))
    .find(saysSomething)
  tiles?.forEach((tile) => addProgressEntry(id, tile))
  return { id, created: true, copied: tiles !== undefined }
}

/* ---------- Days when nothing changed ---------- */

const saysSomething = (tiles: ProgressEntry[]) => tiles.some((e) => e.hot || e.phase || e.notes.trim())

/**
 * The days with the same notes and phases as the one they started from. HOT is
 * of the project, the same in every day, so it does not count. A day stays when
 * a text links to it, or when an old version left a name or a text of its own.
 */
function unchangedReports(): Set<string> {
  const tilesOf = Map.groupBy(
    allRows<ProgressEntry & EntryRow>(`SELECT * FROM progress_entries`).map(mapEntry),
    (tile) => tile.progress_report_id,
  )
  const linked = linkedReports()
  const unchanged = new Set<string>()
  let start = new Map<string, ProgressEntry>()
  let bodyBefore = ''
  for (const { id, title, body } of allReports().reverse()) {
    const tiles = tilesOf.get(id) ?? []
    // A project without a tile was archived, or came later: nobody changed it.
    const changed = tiles.some(({ project_id, phase, notes }) => {
      const before = start.get(project_id)
      return phase !== (before?.phase ?? null) || notes.trim() !== (before?.notes ?? '').trim()
    })
    const ownName = title !== '' && !/^\d{4}-\d{2}-\d{2} (Progress|SAL)$/.test(title)
    const ownBody = body.trim() !== '' && body !== bodyBefore
    if (!changed && !ownName && !ownBody && !linked.has(id)) unchanged.add(id)
    if (saysSomething(tiles)) start = new Map(tiles.map((tile) => [tile.project_id, tile]))
    bodyBefore = body
  }
  return unchanged
}

/** The days that a text of the vault links to. */
function linkedReports(): Set<string> {
  const address = '(twice://progress-report/'
  const texts = Object.entries(TEXTS).flatMap(([table, column]) =>
    allRows<{ text: string }>(
      `SELECT ${column} AS text FROM ${table} WHERE instr(${column}, :address) > 0`,
      { address },
    ),
  )
  return new Set(
    texts.flatMap(({ text }) => text.split(address).slice(1).map((rest) => rest.split(')', 1)[0])),
  )
}

/* ---------- Tiles ---------- */

type EntryRow = Record<ProgressPhase, number> & { progress_report_id: string }

const mapEntry = <T extends ProgressEntry & EntryRow>(row: T) => ({
  ...row,
  hot: Boolean(row.hot),
  phase: phaseOf(row),
})

function listProgressEntries(reportId: string): ProgressEntry[] {
  return allRows<ProgressEntry & EntryRow>(
    `SELECT e.* FROM progress_entries e JOIN projects p ON p.id = e.project_id
     WHERE e.progress_report_id = :reportId AND p.archived = 0
     ORDER BY e.hot DESC, e.sort_order, e.id`,
    { reportId },
  ).map(mapEntry)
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
