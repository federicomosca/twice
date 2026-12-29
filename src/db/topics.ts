/** Topics (table `temi`). */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { clampDueToParent, normalizeCalendarDateTime } from '../lib/calendarDates'
import { formatLocalStamp } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { intToPriority, priorityToInt } from '../lib/itemPriority'
import { sortTemi } from '../lib/itemSort'
import { isTemaComplete } from '../lib/itemStatus'
import { parseTemaType } from '../lib/itemType'
import { getDatabase, persistDatabase } from './client'
import { deleteEntityDocuments, stampDocumentFlags } from './documents'
import { deleteAssignments } from './people'
import { getProject } from './projects'
import { deleteRelationsForItems } from './relations'
import { allRows, nowIso, oneRow } from './rows'
import type { ItemPriority, Tema, TemaStage, TemaType } from './types'

export function mapStage(v: SqlValue): TemaStage | null {
  if (v == null || v === '') return null
  const s = String(v).trim()
  return s || null
}

export function mapDueDay(v: SqlValue): string | null {
  if (v == null || v === '') return null
  return normalizeCalendarDateTime(String(v))
}

export function mapTema(r: Record<string, SqlValue>): Tema {
  const created_at = String(r.created_at)
  const updated = r.updated_at == null || r.updated_at === '' ? created_at : String(r.updated_at)
  return {
    id: String(r.id),
    project_id: String(r.project_id),
    title: String(r.title),
    notes: String(r.notes ?? ''),
    stage: mapStage(r.stage),
    tema_type: parseTemaType(r.tema_type),
    priority: intToPriority(Number(r.priority ?? 2)),
    start_date: mapDueDay(r.start_date),
    end_date: mapDueDay(r.end_date),
    due_at: mapDueDay(r.due_at),
    dashboard_hidden: Number(r.dashboard_hidden ?? 0) === 1,
    created_at,
    updated_at: updated,
  }
}

export function getTema(id: string): Tema | null {
  const row = oneRow(`SELECT * FROM temi WHERE id = :id`, { ':id': id })
  return row ? mapTema(row) : null
}

export function listTemiForProject(projectId: string): Tema[] {
  return sortTemi(
    allRows(
      `SELECT * FROM temi WHERE project_id = :pid ORDER BY created_at DESC`,
      { ':pid': projectId },
    ).map(mapTema),
  )
}

export function countTemaChildren(temaId: string): { items: number } {
  const items = Number(
    allRows(`SELECT COUNT(*) AS n FROM items WHERE tema_id = :id`, {
      ':id': temaId,
    })[0]?.n ?? 0,
  )
  return { items }
}

export function createTema(
  project_id: string,
  title: string,
  notes = '',
  stage: TemaStage | null = 'sviluppo',
  due_at: string | null = null,
  tema_type: TemaType | null = null,
  priority: ItemPriority = 2,
  start_date: string | null = null,
): Tema {
  const db = getDatabase()
  const id = uuid()
  const created_at = nowIso()
  db.run(
    `INSERT INTO temi (id, project_id, title, notes, stage, tema_type, priority, start_date, end_date, due_at, created_at, updated_at)
     VALUES (:id, :project_id, :title, :notes, :stage, :tema_type, :priority, :start_date, NULL, :due_at, :created_at, :updated_at)`,
    {
      ':id': id,
      ':project_id': project_id,
      ':title': title.trim(),
      ':notes': notes,
      ':stage': stage,
      ':tema_type': tema_type === 'mixed' ? null : tema_type,
      ':priority': priorityToInt(priority),
      ':start_date': normalizeCalendarDateTime(start_date),
      ':due_at': normalizeCalendarDateTime(due_at),
      ':created_at': created_at,
      ':updated_at': created_at,
    },
  )
  persistDatabase()
  return getTema(id)!
}

export function updateTema(
  id: string,
  patch: Partial<
    Pick<
      Tema,
      | 'title'
      | 'notes'
      | 'stage'
      | 'tema_type'
      | 'due_at'
      | 'priority'
      | 'dashboard_hidden'
    >
  >,
): Tema {
  const current = getTema(id)
  if (!current) throw new Error(tr('Topic not found'))
  const next = { ...current, ...patch, updated_at: nowIso() }
  if (next.tema_type === 'mixed') next.tema_type = null
  // Type inherit is create-only (createItem). Do not rewrite child item_type.
  // Start / end are auto (first track / all items Done) — ignore editor patches.
  next.start_date = current.start_date
  next.end_date = current.end_date
  next.due_at = normalizeCalendarDateTime(next.due_at)
  const db = getDatabase()
  db.run(
    `UPDATE temi SET title = :title, notes = :notes, stage = :stage, tema_type = :tema_type, priority = :priority, start_date = :start_date, end_date = :end_date, due_at = :due_at, dashboard_hidden = :dashboard_hidden, updated_at = :updated_at WHERE id = :id`,
    {
      ':id': id,
      ':title': next.title,
      ':notes': next.notes,
      ':stage': next.stage,
      ':tema_type': next.tema_type,
      ':priority': priorityToInt(next.priority),
      ':start_date': next.start_date,
      ':end_date': next.end_date,
      ':due_at': next.due_at,
      ':dashboard_hidden': next.dashboard_hidden ? 1 : 0,
      ':updated_at': next.updated_at,
    },
  )
  if (patch.dashboard_hidden !== undefined) {
    // The Tema switch covers every item in it; single items can still differ.
    db.run(`UPDATE items SET dashboard_hidden = :dashboard_hidden WHERE tema_id = :id`, {
      ':dashboard_hidden': next.dashboard_hidden ? 1 : 0,
      ':id': id,
    })
  }
  clampItemsDueToTema(id, next.due_at)
  persistDatabase()
  return getTema(id)!
}

function clampItemsDueToTema(temaId: string, temaDue: string | null): void {
  const max = normalizeCalendarDateTime(temaDue)
  if (!max) return
  const db = getDatabase()
  const rows = allRows(`SELECT id, due_at FROM items WHERE tema_id = :id`, {
    ':id': temaId,
  })
  for (const row of rows) {
    const current = mapDueDay(row.due_at)
    const clamped = clampDueToParent(current, max)
    if (clamped !== current) {
      db.run(`UPDATE items SET due_at = :due WHERE id = :id`, {
        ':due': clamped,
        ':id': row.id,
      })
    }
  }
}

/** Set by the app, to react when the last Item of a Topic is marked Done. */
export const topicClosed = {
  notify: (_temaId: string): void => {},
}

export function stampTemaEndIfComplete(temaId: string, stampAt: string): void {
  const tema = getTema(temaId)
  if (!tema || tema.end_date) return
  const items = allRows(`SELECT status FROM items WHERE tema_id = :id`, {
    ':id': temaId,
  }).map((r) => ({ status: String(r.status) }))
  if (!isTemaComplete(items)) return
  const stamp = normalizeCalendarDateTime(stampAt) ?? formatLocalStamp()
  getDatabase().run(
    `UPDATE temi SET end_date = :day, updated_at = :updated WHERE id = :id`,
    {
      ':day': stamp,
      ':updated': nowIso(),
      ':id': temaId,
    },
  )
  topicClosed.notify(temaId)
}

/** Delete tema and its items (time entries cascade). */
export function deleteTema(id: string): void {
  if (!getTema(id)) throw new Error(tr('Topic not found'))
  const db = getDatabase()
  const itemIds = allRows(`SELECT id FROM items WHERE tema_id = :id`, {
    ':id': id,
  }).map((r) => String(r.id))
  db.run(
    `DELETE FROM entity_links WHERE owner_kind = 'tema' AND owner_id = :id`,
    { ':id': id },
  )
  for (const itemId of itemIds) {
    db.run(
      `DELETE FROM entity_links WHERE owner_kind = 'item' AND owner_id = :id`,
      { ':id': itemId },
    )
  }
  deleteRelationsForItems(itemIds)
  deleteEntityDocuments('tema', [id])
  deleteEntityDocuments('item', itemIds)
  deleteAssignments('tema', [id])
  deleteAssignments('item', itemIds)
  db.run(`DELETE FROM items WHERE tema_id = :id`, { ':id': id })
  db.run(`DELETE FROM temi WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Move a tema (and its items) to another project. */
export function moveTema(temaId: string, projectId: string): Tema {
  const tema = getTema(temaId)
  const project = getProject(projectId)
  if (!tema) throw new Error(tr('Topic not found'))
  if (!project) throw new Error(tr('Project not found'))
  if (tema.project_id === projectId) return tema
  stampDocumentFlags({ temaId })
  const db = getDatabase()
  db.run(`UPDATE temi SET project_id = :project_id, updated_at = :updated_at WHERE id = :id`, {
    ':project_id': projectId,
    ':updated_at': nowIso(),
    ':id': temaId,
  })
  db.run(
    `UPDATE items SET project_id = :project_id, updated_at = :updated_at WHERE tema_id = :tema_id`,
    {
      ':project_id': projectId,
      ':updated_at': nowIso(),
      ':tema_id': temaId,
    },
  )
  persistDatabase()
  return getTema(temaId)!
}

export function getLatestTemaForProject(projectId: string): Tema | null {
  const rows = allRows(
    `SELECT * FROM temi WHERE project_id = :project_id ORDER BY created_at DESC LIMIT 1`,
    { ':project_id': projectId },
  )
  return rows[0] ? mapTema(rows[0]) : null
}
