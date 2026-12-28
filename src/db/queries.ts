import type { BindParams, SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import {
  matchProjectIdForSalHeading,
  parseSalMarkdown,
} from '../lib/salMarkdown'
import { getDatabase, persistDatabase } from './client'
import { deleteAssignments } from './people'
import { parseCrmArtifact } from '../lib/crmArtifact'
import { intToPriority, priorityToInt } from '../lib/itemPriority'
import {
  compareTemi,
  ITEM_LIST_ORDER_SQL,
  sortItems,
  sortTemi,
  sortTemiInProject,
} from '../lib/itemSort'
import {
  defaultItemTypeForTema,
  defaultStageForTema,
  parseItemType,
  parseTemaType,
} from '../lib/itemType'
import {
  isOpenItemStatus,
  isPickupSuspendedStatus,
  isTemaComplete,
} from '../lib/itemStatus'
import { formatLocalStamp } from '../lib/formatDate'
import { clampDueToParent, normalizeCalendarDateTime } from '../lib/calendarDates'
import {
  canonicalItemStatuses,
  canonicalItemTypes,
  canonicalStages,
  defaultConfigForType,
  parseProjectConfig,
  pinLabeledOptions,
  pinPriorities,
  serializeProjectConfig,
  type ProjectConfig,
} from '../lib/projectConfig'
import {
  defaultWorkspaceEntityConfig,
  parseWorkspaceEntityConfig,
  projectConfigFromEntity,
  serializeWorkspaceEntityConfig,
  type WorkspaceEntityConfig,
} from '../lib/workspaceEntityConfig'
import { parseProjectTypeId } from '../lib/projectTypes'
import {
  dayOfLocalDateTime,
  normalizeOfficeArrivalInput,
} from '../lib/officeArrival'
import { mergeSalPhasePatch, salPhaseFlags, resolveSalPhase } from '../lib/salPhase'
import type {
  Account,
  CrmArtifact,
  EntityLink,
  EntityLinkKind,
  EntityLinkOwnerKind,
  ItemRelation,
  ItemRelationMode,
  Item,
  ItemPriority,
  ItemStatus,
  ItemType,
  TemaStage,
  TemaType,
  Book,
  Lesson,
  Note,
  NoteDocument,
  ArchivedDocument,
  DocumentOwnerKind,
  EntityDocument,
  DocumentTarget,
  LooseDocument,
  NoteKind,
  OfficeDay,
  Project,
  ProjectDocument,
  ProjectTemplate,
  Sal,
  SalEntry,
  Tema,
  TreeAccount,
  TreeProject,
  WorkspaceSettings,
} from './types'
import { ACCOUNT_COLORS, SAL_TILE_COLORS } from './types'
import { tr } from '../lib/i18n/tr'

/** Soft cap so imported docs stay light in the local vault. */
export const MAX_PROJECT_DOCUMENT_BYTES = 5 * 1024 * 1024
/** Same soft cap for files imported into notes. */
export const MAX_NOTE_DOCUMENT_BYTES = MAX_PROJECT_DOCUMENT_BYTES

function bool(n: number | null | undefined): boolean {
  return Boolean(n)
}

function mapAccount(r: Record<string, SqlValue>): Account {
  return {
    id: String(r.id),
    name: String(r.name),
    active: bool(Number(r.active)),
    notes: String(r.notes ?? ''),
    color: String(r.color || ACCOUNT_COLORS[2]),
    created_at: String(r.created_at),
  }
}

function nextAccountColor(): string {
  const n = Number(
    allRows(`SELECT COUNT(*) AS n FROM accounts`)[0]?.n ?? 0,
  )
  return ACCOUNT_COLORS[n % ACCOUNT_COLORS.length]
}

function mapProject(r: Record<string, SqlValue>): Project {
  const rawAccount = r.account_id
  const legacyCrm = r.crm == null ? true : bool(Number(r.crm))
  const project_type = parseProjectTypeId(
    r.project_type,
    legacyCrm ? 'software_dev' : 'compliance',
  )
  let config_json = String(r.config_json ?? '').trim()
  if (!config_json) {
    config_json = serializeProjectConfig(defaultConfigForType(project_type))
  }
  return {
    id: String(r.id),
    account_id:
      rawAccount == null || rawAccount === '' ? null : String(rawAccount),
    name: String(r.name),
    summary: String(r.summary ?? ''),
    start_date: mapDueDay(r.start_date),
    end_date: mapDueDay(r.end_date),
    gitlab_url: r.gitlab_url == null ? null : String(r.gitlab_url),
    hot: bool(Number(r.hot ?? 0)),
    hot_sort_order: Number(r.hot_sort_order ?? 0),
    online: bool(Number(r.online ?? 0)),
    archived: bool(Number(r.archived ?? 0)),
    project_type: String(project_type),
    config_json,
    created_at: String(r.created_at),
  }
}

/**
 * Resolved config for a project — workspace entity config wins
 * (Templates model removed). Falls back to the project snapshot.
 */
export function getProjectConfig(project: Project): ProjectConfig {
  const entity = getWorkspaceEntityConfig()
  const fromEntity = projectConfigFromEntity(entity)
  const snap = parseProjectConfig(project.config_json, project.project_type)
  return {
    ...fromEntity,
    project_urls: snap.project_urls ?? entity.project_urls,
    project_local_paths:
      snap.project_local_paths ?? entity.project_local_paths,
    project_documents: snap.project_documents ?? entity.project_documents,
  }
}

export type ProjectSectionKey =
  | 'project_urls'
  | 'project_local_paths'
  | 'project_documents'

/** Saved entries that turning a section off would hide, Topics and Items included. */
export function countProjectSectionData(
  projectId: string,
  key: ProjectSectionKey,
): number {
  const params = { ':id': projectId }
  if (key === 'project_documents') {
    return Number(
      oneRow(
        `SELECT COUNT(*) AS n FROM project_documents WHERE project_id = :id`,
        params,
      )?.n ?? 0,
    )
  }
  return Number(
    oneRow(
      `SELECT COUNT(*) AS n FROM entity_links
       WHERE link_kind = :lk AND (
         (owner_kind = 'project' AND owner_id = :id)
         OR (owner_kind = 'tema' AND owner_id IN (SELECT id FROM temi WHERE project_id = :id))
         OR (owner_kind = 'item' AND owner_id IN (SELECT id FROM items WHERE project_id = :id))
       )`,
      { ...params, ':lk': key === 'project_urls' ? 'url' : 'path' },
    )?.n ?? 0,
  )
}

/** What turning a vault switch off would hide. Projects with their own choice keep it. */
export function countVaultSwitchData(
  key: ProjectSectionKey | 'tema_due_dates' | 'tema_priority',
): number {
  if (key === 'tema_due_dates' || key === 'tema_priority') {
    const where =
      key === 'tema_due_dates'
        ? `COALESCE(start_date, end_date, due_at) IS NOT NULL`
        : `priority <> 2`
    return Number(
      oneRow(`SELECT COUNT(*) AS n FROM temi WHERE ${where}`, {})?.n ?? 0,
    )
  }
  return allRows(`SELECT id, project_type, config_json FROM projects`)
    .filter(
      (r) =>
        parseProjectConfig(
          String(r.config_json ?? ''),
          String(r.project_type) as Project['project_type'],
        )[key] === undefined,
    )
    .reduce((n, r) => n + countProjectSectionData(String(r.id), key), 0)
}

/** Per-project URLs / Local paths / Documents overlays (vault defaults otherwise). */
export function updateProjectSectionFlags(
  projectId: string,
  patch: Partial<{
    project_urls: boolean
    project_local_paths: boolean
    project_documents: boolean
  }>,
): Project {
  const project = getProject(projectId)
  if (!project) throw new Error(tr('Project not found'))
  const entity = getWorkspaceEntityConfig()
  const snap = parseProjectConfig(project.config_json, project.project_type)
  const next = {
    ...snap,
    project_urls: patch.project_urls ?? snap.project_urls ?? entity.project_urls,
    project_local_paths:
      patch.project_local_paths ??
      snap.project_local_paths ??
      entity.project_local_paths,
    project_documents:
      patch.project_documents ??
      snap.project_documents ??
      entity.project_documents,
  }
  stampDocumentFlags({ projectId })
  return updateProject(projectId, {
    config_json: serializeProjectConfig(next),
  })
}

/** Workspace-scoped Project / Tema / Item entity config. */
export function getWorkspaceEntityConfig(): WorkspaceEntityConfig {
  const settings = getWorkspaceSettings()
  return parseWorkspaceEntityConfig(settings.entity_config_json)
}

/** Patch workspace entity config and persist. */
export function updateWorkspaceEntityConfig(
  patch: Partial<WorkspaceEntityConfig>,
): WorkspaceEntityConfig {
  const current = getWorkspaceEntityConfig()
  const next: WorkspaceEntityConfig = {
    ...current,
    ...patch,
    dimensions: {
      ...current.dimensions,
      ...(patch.dimensions ?? {}),
      type: true,
      status: true,
    },
    stages: pinLabeledOptions(patch.stages ?? current.stages, canonicalStages()),
    item_types: pinLabeledOptions(
      (patch.item_types ?? current.item_types).filter((t) => t.id !== 'mixed'),
      canonicalItemTypes(),
    ),
    statuses: pinLabeledOptions(
      patch.statuses ?? current.statuses,
      canonicalItemStatuses(),
    ),
    priorities: pinPriorities(patch.priorities ?? current.priorities),
  }
  updateWorkspaceSettings({
    entity_config_json: serializeWorkspaceEntityConfig(next),
  })
  return next
}

export function listArtifactTags(): string[] {
  const fromConfig = getWorkspaceEntityConfig().artifact_tags
  const seen = new Set(fromConfig.map((t) => t.toLowerCase()))
  const out = [...fromConfig]
  for (const row of allRows(
    `SELECT DISTINCT crm_artifact AS t FROM items
     WHERE crm_artifact IS NOT NULL AND TRIM(crm_artifact) != ''`,
  )) {
    const t = String(row.t ?? '').trim()
    if (!t) continue
    const key = t.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(t)
  }
  return out
}

export function rememberArtifactTag(tag: string): void {
  const t = tag.trim()
  if (!t) return
  const current = getWorkspaceEntityConfig()
  if (current.artifact_tags.some((x) => x.toLowerCase() === t.toLowerCase())) {
    return
  }
  updateWorkspaceEntityConfig({
    artifact_tags: [...current.artifact_tags, t],
  })
}

export type ArtifactTagEdit = {
  /** Original catalog value when loaded; null if newly added. */
  origin: string | null
  label: string
}

/** Save vault artifact tags; rename/remove matching item values. */
export function applyArtifactTagCatalog(rows: ArtifactTagEdit[]): string[] {
  const previous = listArtifactTags()
  const next: string[] = []
  const seen = new Set<string>()
  const originToNew = new Map<string, string | null>()
  for (const t of previous) {
    originToNew.set(t.toLowerCase(), null)
  }
  for (const row of rows) {
    const label = row.label.trim()
    if (!label) continue
    const key = label.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    next.push(label)
    if (row.origin) originToNew.set(row.origin.toLowerCase(), label)
  }
  const db = getDatabase()
  for (const [originKey, newLabel] of originToNew) {
    if (newLabel && newLabel.toLowerCase() === originKey) continue
    if (newLabel) {
      db.run(
        `UPDATE items SET crm_artifact = :n WHERE lower(trim(crm_artifact)) = :o`,
        { ':n': newLabel, ':o': originKey },
      )
    } else {
      db.run(
        `UPDATE items SET crm_artifact = NULL WHERE lower(trim(crm_artifact)) = :o`,
        { ':o': originKey },
      )
    }
  }
  persistDatabase()
  updateWorkspaceEntityConfig({ artifact_tags: next })
  return next
}

function mapEntityLink(r: Record<string, SqlValue>): EntityLink {
  const owner_kind = String(r.owner_kind) as EntityLinkOwnerKind
  const link_kind = String(r.link_kind) as EntityLinkKind
  return {
    id: String(r.id),
    owner_kind,
    owner_id: String(r.owner_id),
    link_kind,
    value: String(r.value ?? ''),
    title: String(r.title ?? ''),
    sort_order: Number(r.sort_order ?? 0),
    created_at: String(r.created_at),
  }
}

function mapProjectDocument(r: Record<string, SqlValue>): ProjectDocument {
  return {
    id: String(r.id),
    project_id: String(r.project_id),
    name: String(r.name),
    mime: String(r.mime ?? 'application/octet-stream'),
    content_b64: String(r.content_b64 ?? ''),
    size_bytes: Number(r.size_bytes ?? 0),
    created_at: String(r.created_at),
  }
}

function mapNoteDocument(r: Record<string, SqlValue>): NoteDocument {
  return {
    id: String(r.id),
    note_id: String(r.note_id),
    name: String(r.name),
    mime: String(r.mime ?? 'application/octet-stream'),
    content_b64: String(r.content_b64 ?? ''),
    size_bytes: Number(r.size_bytes ?? 0),
    created_at: String(r.created_at),
  }
}

function nestProject(
  project: Project,
  temi: Tema[],
  items: Item[],
): TreeProject {
  const projectTemi = temi.filter((t) => t.project_id === project.id)
  return {
    ...project,
    temi: sortTemiInProject(
      projectTemi.map((tema) => ({
        ...tema,
        items: sortItems(
          items.filter((i) => i.tema_id === tema.id),
          () => tema.stage,
        ),
      })),
    ),
    looseItems: sortItems(
      items.filter((i) => i.project_id === project.id && i.tema_id == null),
    ),
  }
}

/** Hot projects: manual order, then name. */
export function compareHotProjects(a: Project, b: Project): number {
  if (a.hot_sort_order !== b.hot_sort_order) {
    return a.hot_sort_order - b.hot_sort_order
  }
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
}

function mapStage(v: SqlValue): TemaStage | null {
  if (v == null || v === '') return null
  const s = String(v).trim()
  return s || null
}

function mapDueDay(v: SqlValue): string | null {
  if (v == null || v === '') return null
  return normalizeCalendarDateTime(String(v))
}

function mapTema(r: Record<string, SqlValue>): Tema {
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

function mapItem(r: Record<string, SqlValue>): Item {
  return {
    id: String(r.id),
    project_id: String(r.project_id),
    tema_id: r.tema_id == null ? null : String(r.tema_id),
    title: String(r.title),
    body: String(r.body ?? ''),
    status: String(r.status) as ItemStatus,
    item_type: parseItemType(r.item_type),
    stage: mapStage(r.stage),
    crm_artifact: parseCrmArtifact(r.crm_artifact),
    to_release: Number(r.to_release ?? 0) === 1,
    priority: intToPriority(Number(r.priority)),
    source_item_id: r.source_item_id == null ? null : String(r.source_item_id),
    start_at: r.start_at == null ? null : String(r.start_at),
    end_at: r.end_at == null ? null : String(r.end_at),
    start_date: mapDueDay(r.start_date),
    end_date: mapDueDay(r.end_date),
    due_at: mapDueDay(r.due_at),
    sort_order: r.sort_order == null ? null : Number(r.sort_order),
    dashboard_hidden: Number(r.dashboard_hidden ?? 0) === 1,
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

function allRows(sql: string, params: BindParams = {}): Record<string, SqlValue>[] {
  const db = getDatabase()
  const stmt = db.prepare(sql)
  stmt.bind(params)
  const rows: Record<string, SqlValue>[] = []
  while (stmt.step()) rows.push(stmt.getAsObject())
  stmt.free()
  return rows
}

function oneRow(sql: string, params: BindParams): Record<string, SqlValue> | null {
  const rows = allRows(sql, params)
  return rows[0] ?? null
}

export function listTree(): TreeAccount[] {
  const accounts = allRows(
    `SELECT * FROM accounts ORDER BY name COLLATE NOCASE`,
  ).map(mapAccount)

  const projects = allRows(
    `SELECT * FROM projects ORDER BY name COLLATE NOCASE`,
  ).map(mapProject)

  const temi = allRows(`SELECT * FROM temi ORDER BY created_at DESC`).map(mapTema)

  const items = allRows(
    `SELECT * FROM items ORDER BY ${ITEM_LIST_ORDER_SQL}`,
  ).map(mapItem)

  return accounts.map((account) => ({
    ...account,
    projects: projects
      .filter((p) => p.account_id === account.id && !p.archived)
      .map((project) => nestProject(project, temi, items)),
  }))
}

/** Active projects with no Account (optional account). */
export function listUnassignedTreeProjects(): TreeProject[] {
  const projects = allRows(
    `SELECT * FROM projects
     WHERE (account_id IS NULL OR account_id = '') AND archived = 0
     ORDER BY name COLLATE NOCASE`,
  ).map(mapProject)
  if (projects.length === 0) return []
  const temi = allRows(`SELECT * FROM temi ORDER BY created_at DESC`).map(mapTema)
  const items = allRows(
    `SELECT * FROM items ORDER BY ${ITEM_LIST_ORDER_SQL}`,
  ).map(mapItem)
  return projects.map((project) => nestProject(project, temi, items))
}

export function getAccount(id: string): Account | null {
  const row = oneRow(`SELECT * FROM accounts WHERE id = :id`, { ':id': id })
  return row ? mapAccount(row) : null
}

export function getProject(id: string): Project | null {
  const row = oneRow(`SELECT * FROM projects WHERE id = :id`, { ':id': id })
  return row ? mapProject(row) : null
}

export function getTema(id: string): Tema | null {
  const row = oneRow(`SELECT * FROM temi WHERE id = :id`, { ':id': id })
  return row ? mapTema(row) : null
}

export function getItem(id: string): Item | null {
  const row = oneRow(`SELECT * FROM items WHERE id = :id`, { ':id': id })
  return row ? mapItem(row) : null
}

export function listTemiForProject(projectId: string): Tema[] {
  return sortTemi(
    allRows(
      `SELECT * FROM temi WHERE project_id = :pid ORDER BY created_at DESC`,
      { ':pid': projectId },
    ).map(mapTema),
  )
}

export function listItemsForProject(projectId: string): Item[] {
  const items = allRows(
    `SELECT * FROM items WHERE project_id = :pid ORDER BY ${ITEM_LIST_ORDER_SQL}`,
    { ':pid': projectId },
  ).map(mapItem)
  // Stage comes from Tema when callers group; flat list sorts without stage.
  return sortItems(items)
}

function nowIso(): string {
  return new Date().toISOString().slice(0, 19)
}

export function createAccount(name: string, notes = ''): Account {
  const db = getDatabase()
  const id = uuid()
  const created_at = nowIso()
  const color = nextAccountColor()
  db.run(
    `INSERT INTO accounts (id, name, active, notes, color, created_at) VALUES (:id, :name, 1, :notes, :color, :created_at)`,
    {
      ':id': id,
      ':name': name.trim(),
      ':notes': notes,
      ':color': color,
      ':created_at': created_at,
    },
  )
  persistDatabase()
  return getAccount(id)!
}

export function updateAccount(
  id: string,
  patch: Partial<Pick<Account, 'name' | 'notes' | 'active' | 'color'>>,
): Account {
  const current = getAccount(id)
  if (!current) throw new Error(tr('Account not found'))
  const next = { ...current, ...patch }
  const db = getDatabase()
  db.run(
    `UPDATE accounts SET name = :name, notes = :notes, active = :active, color = :color WHERE id = :id`,
    {
      ':id': id,
      ':name': next.name,
      ':notes': next.notes,
      ':active': next.active ? 1 : 0,
      ':color': next.color,
    },
  )
  persistDatabase()
  return getAccount(id)!
}

/** Counts used in delete confirmations. */
export function countAccountChildren(accountId: string): {
  projects: number
  temi: number
  items: number
} {
  const projects = Number(
    allRows(`SELECT COUNT(*) AS n FROM projects WHERE account_id = :id`, {
      ':id': accountId,
    })[0]?.n ?? 0,
  )
  const temi = Number(
    allRows(
      `SELECT COUNT(*) AS n FROM temi WHERE project_id IN (SELECT id FROM projects WHERE account_id = :id)`,
      { ':id': accountId },
    )[0]?.n ?? 0,
  )
  const items = Number(
    allRows(
      `SELECT COUNT(*) AS n FROM items WHERE project_id IN (SELECT id FROM projects WHERE account_id = :id)`,
      { ':id': accountId },
    )[0]?.n ?? 0,
  )
  return { projects, temi, items }
}

export function countProjectChildren(projectId: string): {
  temi: number
  items: number
} {
  const temi = Number(
    allRows(`SELECT COUNT(*) AS n FROM temi WHERE project_id = :id`, {
      ':id': projectId,
    })[0]?.n ?? 0,
  )
  const items = Number(
    allRows(`SELECT COUNT(*) AS n FROM items WHERE project_id = :id`, {
      ':id': projectId,
    })[0]?.n ?? 0,
  )
  return { temi, items }
}

export function countTemaChildren(temaId: string): { items: number } {
  const items = Number(
    allRows(`SELECT COUNT(*) AS n FROM items WHERE tema_id = :id`, {
      ':id': temaId,
    })[0]?.n ?? 0,
  )
  return { items }
}

/** Delete account and cascaded projects / temi / items / SAL tiles. */
export function deleteAccount(id: string): void {
  if (!getAccount(id)) throw new Error(tr('Account not found'))
  const db = getDatabase()
  const projectIds = allRows(
    `SELECT id FROM projects WHERE account_id = :id`,
    { ':id': id },
  ).map((r) => String(r.id))
  if (projectIds.length > 0) {
    const placeholders = projectIds.map((_, i) => `:p${i}`).join(', ')
    const binds: BindParams = {}
    projectIds.forEach((pid, i) => {
      binds[`:p${i}`] = pid
    })
    db.run(
      `UPDATE notes SET project_id = NULL WHERE project_id IN (${placeholders})`,
      binds,
    )
  }
  db.run(`DELETE FROM accounts WHERE id = :id`, { ':id': id })
  persistDatabase()
}

export function createProject(input: {
  /** Omit / null = project with no Account. */
  account_id?: string | null
  name: string
  summary?: string
  gitlab_url?: string | null
  start_date?: string | null
  project_type?: string
  config_json?: string
}): Project {
  const db = getDatabase()
  const id = uuid()
  const created_at = nowIso()
  const accountId = input.account_id?.trim() ? input.account_id.trim() : null
  if (accountId && !getAccount(accountId)) {
    throw new Error(tr('Account not found'))
  }
  const project_type = parseProjectTypeId(
    input.project_type,
    'software_dev',
  )
  // Snapshot workspace entity config onto the project row for dump compat.
  const config_json =
    input.config_json?.trim() ||
    serializeProjectConfig(
      projectConfigFromEntity(getWorkspaceEntityConfig()),
    )
  db.run(
    `INSERT INTO projects (
      id, account_id, name, summary, start_date, end_date, gitlab_url,
      hot, hot_sort_order, online, archived, crm, project_type, config_json, created_at
    ) VALUES (
      :id, :account_id, :name, :summary, :start_date, NULL, :gitlab_url,
      0, 0, 0, 0, 1, :project_type, :config_json, :created_at
    )`,
    {
      ':id': id,
      ':account_id': accountId,
      ':name': input.name.trim(),
      ':summary': input.summary?.trim() ?? '',
      ':start_date': normalizeCalendarDateTime(input.start_date ?? null),
      ':gitlab_url': input.gitlab_url ?? null,
      ':project_type': String(project_type),
      ':config_json': config_json,
      ':created_at': created_at,
    },
  )
  persistDatabase()
  return getProject(id)!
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

function stampTemaEndIfComplete(temaId: string, stampAt: string): void {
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

export function createItem(input: {
  project_id: string
  tema_id?: string | null
  title: string
  body?: string
  status?: ItemStatus
  item_type?: ItemType | null
  stage?: TemaStage | null
  crm_artifact?: CrmArtifact | null
  to_release?: boolean
  priority?: ItemPriority
  source_item_id?: string | null
  due_at?: string | null
}): Item {
  const db = getDatabase()
  const id = uuid()
  const created_at = nowIso()
  const temaId = input.tema_id ?? null
  const tema = temaId ? getTema(temaId) : null
  const entity = getWorkspaceEntityConfig()
  let itemType: ItemType | null
  if (input.item_type !== undefined) {
    itemType = input.item_type
  } else if (tema) {
    itemType = defaultItemTypeForTema(tema.tema_type)
  } else {
    itemType = null
  }
  let stage: TemaStage | null
  if (input.stage !== undefined) {
    stage = input.stage
  } else if (tema) {
    stage = defaultStageForTema(tema.stage)
  } else {
    stage = null
  }
  let priority: ItemPriority = 2
  if (input.priority !== undefined) {
    priority = input.priority
  } else if (tema && entity.tema_priority) {
    priority = tema.priority
  }
  db.run(
    `INSERT INTO items (
      id, project_id, tema_id, title, body, status,
      item_type, stage, crm_artifact, to_release, priority, source_item_id, start_at, end_at, start_date, end_date, due_at, dashboard_hidden, created_at, updated_at
    ) VALUES (
      :id, :project_id, :tema_id, :title, :body, :status,
      :item_type, :stage, :crm_artifact, :to_release, :priority, :source_item_id, :start_at, NULL, NULL, NULL, :due_at, :dashboard_hidden, :created_at, :updated_at
    )`,
    {
      ':id': id,
      ':project_id': input.project_id,
      ':tema_id': temaId,
      ':title': input.title.trim(),
      ':body': input.body ?? '',
      ':status': input.status ?? 'todo',
      ':item_type': itemType,
      ':stage': stage,
      ':crm_artifact': input.crm_artifact ?? null,
      ':to_release': input.to_release ? 1 : 0,
      ':priority': priorityToInt(priority),
      ':source_item_id': input.source_item_id ?? null,
      ':start_at': created_at,
      // Unless one is given, a new item takes the Tema's due date.
      ':due_at': clampDueToParent(
        input.due_at === undefined ? (tema?.due_at ?? null) : input.due_at,
        tema?.due_at ?? null,
      ),
      ':dashboard_hidden': tema?.dashboard_hidden ? 1 : 0,
      ':created_at': created_at,
      ':updated_at': created_at,
    },
  )
  persistDatabase()
  return getItem(id)!
}

/** Items not hidden from the team dashboard, with where they belong. */
export function listDashboardItems(): Array<{
  item: Item
  tema: Tema | null
  project: Project
}> {
  const items = allRows(
    `SELECT items.* FROM items
     JOIN projects ON projects.id = items.project_id
     WHERE items.dashboard_hidden = 0 AND projects.archived = 0`,
  ).map(mapItem)
  return sortItems(items).map((item) => ({
    item,
    tema: item.tema_id ? getTema(item.tema_id) : null,
    project: getProject(item.project_id)!,
  }))
}

/** Save the order the user gave by dragging; it is not a content change. */
export function setItemOrder(ids: string[]): void {
  const db = getDatabase()
  ids.forEach((id, index) => {
    db.run(`UPDATE items SET sort_order = :sort_order WHERE id = :id`, {
      ':sort_order': index,
      ':id': id,
    })
  })
  persistDatabase()
}

export function updateItem(
  id: string,
  patch: Partial<
    Pick<
      Item,
      | 'title'
      | 'body'
      | 'status'
      | 'item_type'
      | 'stage'
      | 'crm_artifact'
      | 'to_release'
      | 'priority'
      | 'tema_id'
      | 'end_at'
      | 'due_at'
      | 'dashboard_hidden'
    >
  >,
): Item {
  const current = getItem(id)
  if (!current) throw new Error(tr('Item not found'))

  const next = {
    ...current,
    ...patch,
    updated_at: nowIso(),
    // Start = first time track (set once). End = marked Done (set once).
    start_date: current.start_date,
    end_date: current.end_date,
  }

  const parentTema = next.tema_id ? getTema(next.tema_id) : null
  next.due_at = clampDueToParent(
    patch.due_at !== undefined ? patch.due_at : current.due_at,
    parentTema?.due_at ?? null,
  )

  if (patch.status === 'done' && !next.end_at) {
    next.end_at = nowIso()
  }
  if (patch.status === 'done' && !next.end_date) {
    next.end_date = formatLocalStamp()
  }
  if (patch.status === 'done' || patch.status === 'suspended') {
    // Done / suspended: priority does not apply — reset to lowest (3).
    next.priority = 3 satisfies ItemPriority
  }
  if (patch.status && patch.status !== 'done') {
    next.end_at = null
  }

  const db = getDatabase()
  db.run(
    `UPDATE items SET
      title = :title,
      body = :body,
      status = :status,
      item_type = :item_type,
      stage = :stage,
      crm_artifact = :crm_artifact,
      to_release = :to_release,
      priority = :priority,
      tema_id = :tema_id,
      end_at = :end_at,
      start_date = :start_date,
      end_date = :end_date,
      due_at = :due_at,
      dashboard_hidden = :dashboard_hidden,
      updated_at = :updated_at
     WHERE id = :id`,
    {
      ':id': id,
      ':title': next.title,
      ':body': next.body,
      ':status': next.status,
      ':item_type': next.item_type,
      ':stage': next.stage,
      ':crm_artifact': next.crm_artifact,
      ':to_release': next.to_release ? 1 : 0,
      ':priority': priorityToInt(next.priority),
      ':tema_id': next.tema_id,
      ':end_at': next.end_at,
      ':start_date': next.start_date,
      ':end_date': next.end_date,
      ':due_at': next.due_at,
      ':dashboard_hidden': next.dashboard_hidden ? 1 : 0,
      ':updated_at': next.updated_at,
    },
  )
  if (patch.status === 'done' && next.tema_id) {
    stampTemaEndIfComplete(next.tema_id, next.end_date ?? formatLocalStamp())
  }
  persistDatabase()
  return getItem(id)!
}

/** Delete a single item (time entries cascade; activity unlinks). */
export function deleteItem(id: string): void {
  if (!getItem(id)) throw new Error(tr('Item not found'))
  const db = getDatabase()
  db.run(
    `DELETE FROM entity_links WHERE owner_kind = 'item' AND owner_id = :id`,
    { ':id': id },
  )
  deleteRelationsForItems([id])
  deleteEntityDocuments('item', [id])
  deleteAssignments('item', [id])
  db.run(`DELETE FROM items WHERE id = :id`, { ':id': id })
  persistDatabase()
}

export function updateProject(
  id: string,
  patch: Partial<
    Pick<
      Project,
      | 'name'
      | 'summary'
      | 'gitlab_url'
      | 'start_date'
      | 'end_date'
      | 'hot'
      | 'hot_sort_order'
      | 'online'
      | 'archived'
      | 'project_type'
      | 'config_json'
    >
  >,
): Project {
  const current = getProject(id)
  if (!current) throw new Error(tr('Project not found'))
  const next = { ...current, ...patch }
  if (patch.start_date !== undefined) {
    next.start_date = normalizeCalendarDateTime(patch.start_date)
  }
  if (patch.end_date !== undefined) {
    next.end_date = normalizeCalendarDateTime(patch.end_date)
  }
  // Changing type without an explicit config → apply that type's standard template.
  if (
    patch.project_type != null &&
    patch.project_type !== current.project_type &&
    patch.config_json === undefined
  ) {
    next.config_json = serializeProjectConfig(
      defaultConfigForType(patch.project_type),
    )
  }
  const db = getDatabase()
  db.run(
    `UPDATE projects SET
      name = :name,
      summary = :summary,
      gitlab_url = :gitlab_url,
      start_date = :start_date,
      end_date = :end_date,
      hot = :hot,
      hot_sort_order = :hot_sort_order,
      online = :online,
      archived = :archived,
      project_type = :project_type,
      config_json = :config_json
     WHERE id = :id`,
    {
      ':id': id,
      ':name': next.name,
      ':summary': next.summary,
      ':gitlab_url': next.gitlab_url,
      ':start_date': next.start_date,
      ':end_date': next.end_date,
      ':hot': next.hot ? 1 : 0,
      ':hot_sort_order': next.hot_sort_order,
      ':online': next.online ? 1 : 0,
      ':archived': next.archived ? 1 : 0,
      ':project_type': next.project_type,
      ':config_json': next.config_json,
    },
  )
  persistDatabase()
  return getProject(id)!
}

function mapProjectTemplate(r: Record<string, SqlValue>): ProjectTemplate {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    project_type: String(r.project_type ?? 'software_dev'),
    builtin: bool(Number(r.builtin ?? 0)),
    config_json: String(r.config_json ?? ''),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

export function getProjectTemplate(id: string): ProjectTemplate | null {
  const row = oneRow(
    `SELECT id, name, project_type, builtin, config_json, created_at, updated_at
     FROM project_templates WHERE id = :id`,
    { ':id': id },
  )
  return row ? mapProjectTemplate(row) : null
}

export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceSettings = {
  show_time_tracking: true,
  accounts_enabled: true,
  default_project_template_id: null,
  nav_pipeline: true,
  nav_time: true,
  nav_learn: true,
  nav_accounts: true,
  nav_calendar: true,
  entity_config_json: serializeWorkspaceEntityConfig(
    defaultWorkspaceEntityConfig(),
  ),
}

export function mapWorkspaceSettings(
  r: Record<string, SqlValue> | null | undefined,
): WorkspaceSettings {
  if (!r) return { ...DEFAULT_WORKSPACE_SETTINGS }
  const tplRaw = r.default_project_template_id
  const entityRaw = String(r.entity_config_json ?? '').trim()
  return {
    // Every page is always on. The columns stay, for older copies of the app.
    show_time_tracking: true,
    accounts_enabled: true,
    default_project_template_id:
      tplRaw == null || String(tplRaw).trim() === ''
        ? null
        : String(tplRaw),
    nav_pipeline: true,
    nav_time: true,
    nav_learn: true,
    nav_accounts: true,
    nav_calendar: true,
    entity_config_json:
      entityRaw || DEFAULT_WORKSPACE_SETTINGS.entity_config_json,
  }
}

/** Load the single-row workspace settings (creates defaults if missing). */
export function getWorkspaceSettings(): WorkspaceSettings {
  try {
    const row = oneRow(
      `SELECT show_time_tracking, accounts_enabled, default_project_template_id,
              nav_pipeline, nav_time, nav_learn, nav_accounts, nav_calendar,
              entity_config_json
       FROM workspace_settings WHERE id = 1`,
      {},
    )
    if (row) return mapWorkspaceSettings(row)
  } catch {
    /* table missing or column missing — try without entity_config_json */
    try {
      const row = oneRow(
        `SELECT show_time_tracking, accounts_enabled, default_project_template_id,
                nav_pipeline, nav_time, nav_learn, nav_accounts, nav_calendar
         FROM workspace_settings WHERE id = 1`,
        {},
      )
      if (row) return mapWorkspaceSettings(row)
    } catch {
      /* fall through */
    }
  }
  return { ...DEFAULT_WORKSPACE_SETTINGS }
}

/** Patch workspace settings and persist. Returns the full row. */
export function updateWorkspaceSettings(
  patch: Partial<WorkspaceSettings>,
): WorkspaceSettings {
  if (patch.entity_config_json !== undefined) stampDocumentFlags()
  const current = getWorkspaceSettings()
  const next: WorkspaceSettings = {
    ...current,
    ...patch,
  }
  if (patch.default_project_template_id !== undefined) {
    const id = patch.default_project_template_id?.trim() || null
    if (id && !getProjectTemplate(id)) {
      throw new Error(tr('Template not found'))
    }
    next.default_project_template_id = id
  }
  if (patch.entity_config_json !== undefined) {
    next.entity_config_json =
      patch.entity_config_json.trim() ||
      DEFAULT_WORKSPACE_SETTINGS.entity_config_json
  }
  const db = getDatabase()
  db.run(
    `INSERT INTO workspace_settings (
      id, show_time_tracking, accounts_enabled, default_project_template_id,
      nav_pipeline, nav_time, nav_learn, nav_accounts, nav_calendar,
      entity_config_json
    ) VALUES (
      1, :show_time_tracking, :accounts_enabled, :default_project_template_id,
      :nav_pipeline, :nav_time, :nav_learn, :nav_accounts, :nav_calendar,
      :entity_config_json
    )
    ON CONFLICT(id) DO UPDATE SET
      show_time_tracking = excluded.show_time_tracking,
      accounts_enabled = excluded.accounts_enabled,
      default_project_template_id = excluded.default_project_template_id,
      nav_pipeline = excluded.nav_pipeline,
      nav_time = excluded.nav_time,
      nav_learn = excluded.nav_learn,
      nav_accounts = excluded.nav_accounts,
      nav_calendar = excluded.nav_calendar,
      entity_config_json = excluded.entity_config_json`,
    {
      ':show_time_tracking': next.show_time_tracking ? 1 : 0,
      ':accounts_enabled': next.accounts_enabled ? 1 : 0,
      ':default_project_template_id': next.default_project_template_id,
      ':nav_pipeline': next.nav_pipeline ? 1 : 0,
      ':nav_time': next.nav_time ? 1 : 0,
      ':nav_learn': next.nav_learn ? 1 : 0,
      ':nav_accounts': next.nav_accounts ? 1 : 0,
      ':nav_calendar': next.nav_calendar ? 1 : 0,
      ':entity_config_json': next.entity_config_json,
    },
  )
  persistDatabase()
  return next
}

/** Time feature + nav are one toggle (kept in sync). */
export function workspaceShowsTimeNav(s: WorkspaceSettings): boolean {
  return s.show_time_tracking
}

/** Accounts feature + nav are one toggle (kept in sync). */
export function workspaceShowsAccountsNav(s: WorkspaceSettings): boolean {
  return s.accounts_enabled
}

function nextHotSortOrder(): number {
  const row = oneRow(
    `SELECT COALESCE(MAX(hot_sort_order), -1) AS m FROM projects WHERE hot != 0 AND archived = 0`,
    {},
  )
  return Number(row?.m ?? -1) + 1
}

/** Toggle project Hot and keep SAL tile Hot flags in sync (same project Hot). */
export function setProjectHot(id: string, hot: boolean): Project {
  const current = getProject(id)
  if (!current) throw new Error(tr('Project not found'))
  const patch: Partial<Pick<Project, 'hot' | 'hot_sort_order'>> = { hot }
  // Newly Hot → append after existing Hot; unmark keeps prior order for re-Hot.
  if (hot && !current.hot) {
    patch.hot_sort_order = nextHotSortOrder()
  }
  const project = updateProject(id, patch)
  const db = getDatabase()
  db.run(`UPDATE sal_entries SET hot = :hot WHERE project_id = :id`, {
    ':id': id,
    ':hot': hot ? 1 : 0,
  })
  persistDatabase()
  return project
}

/**
 * Move a Hot project one step up/down among Hot projects.
 * Non-Hot projects are ignored; Hot always stays above non-Hot in Pickup.
 */
export function moveHotProject(
  id: string,
  direction: 'up' | 'down',
): boolean {
  const project = getProject(id)
  if (!project?.hot || project.archived) return false

  const hot = allRows(
    `SELECT id, hot_sort_order, name FROM projects
     WHERE hot != 0 AND archived = 0
     ORDER BY hot_sort_order ASC, name COLLATE NOCASE ASC, id ASC`,
  )
  const idx = hot.findIndex((row) => String(row.id) === id)
  if (idx < 0) return false
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1
  if (swapIdx < 0 || swapIdx >= hot.length) return false

  const db = getDatabase()
  // Normalize sequential orders first so ties (legacy 0s) still swap correctly.
  for (let i = 0; i < hot.length; i++) {
    const rowId = String(hot[i].id)
    if (Number(hot[i].hot_sort_order) !== i) {
      db.run(`UPDATE projects SET hot_sort_order = :o WHERE id = :id`, {
        ':o': i,
        ':id': rowId,
      })
      hot[i].hot_sort_order = i
    }
  }

  const a = Number(hot[idx].hot_sort_order)
  const b = Number(hot[swapIdx].hot_sort_order)
  db.run(`UPDATE projects SET hot_sort_order = :o WHERE id = :id`, {
    ':o': b,
    ':id': String(hot[idx].id),
  })
  db.run(`UPDATE projects SET hot_sort_order = :o WHERE id = :id`, {
    ':o': a,
    ':id': String(hot[swapIdx].id),
  })
  persistDatabase()
  return true
}

/** Toggle project Online (live / in esercizio) — shown on SAL next to Hot. */
export function setProjectOnline(id: string, online: boolean): Project {
  return updateProject(id, { online })
}

export function setProjectArchived(id: string, archived: boolean): Project {
  return updateProject(id, { archived })
}

export type ArchivedProjectRow = Project & {
  account_name: string
  account_color: string
}

/** Archived projects for the Archive view (not in the active sidebar tree). */
export function listArchivedProjects(): ArchivedProjectRow[] {
  return allRows(
    `SELECT p.*, a.name AS account_name, a.color AS account_color
     FROM projects p
     LEFT JOIN accounts a ON a.id = p.account_id
     WHERE p.archived = 1
     ORDER BY p.name COLLATE NOCASE`,
  ).map((r) => ({
    ...mapProject(r),
    account_name: String(r.account_name ?? ''),
    account_color: String(r.account_color ?? '#3d6ea8'),
  }))
}

/** Delete project (cascades temi/items/SAL entries/docs); unlinks notes + links. */
export function deleteProject(id: string): void {
  if (!getProject(id)) throw new Error(tr('Project not found'))
  const db = getDatabase()
  db.run(`UPDATE notes SET project_id = NULL WHERE project_id = :id`, {
    ':id': id,
  })
  const temaIds = allRows(`SELECT id FROM temi WHERE project_id = :id`, {
    ':id': id,
  }).map((r) => String(r.id))
  const itemIds = allRows(`SELECT id FROM items WHERE project_id = :id`, {
    ':id': id,
  }).map((r) => String(r.id))
  db.run(
    `DELETE FROM entity_links WHERE owner_kind = 'project' AND owner_id = :id`,
    { ':id': id },
  )
  for (const temaId of temaIds) {
    db.run(
      `DELETE FROM entity_links WHERE owner_kind = 'tema' AND owner_id = :id`,
      { ':id': temaId },
    )
  }
  for (const itemId of itemIds) {
    db.run(
      `DELETE FROM entity_links WHERE owner_kind = 'item' AND owner_id = :id`,
      { ':id': itemId },
    )
  }
  deleteRelationsForItems(itemIds)
  deleteEntityDocuments('tema', temaIds)
  deleteEntityDocuments('item', itemIds)
  deleteAssignments('tema', temaIds)
  deleteAssignments('item', itemIds)
  db.run(
    `DELETE FROM manual_page_topics WHERE page_id IN (SELECT id FROM manual_pages WHERE project_id = :id)`,
    { ':id': id },
  )
  db.run(`DELETE FROM manual_pages WHERE project_id = :id`, { ':id': id })
  db.run(`DELETE FROM manual_fields WHERE project_id = :id`, { ':id': id })
  db.run(`DELETE FROM projects WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Move a project to another account, or clear Account (null). */
export function moveProject(
  projectId: string,
  accountId: string | null,
): Project {
  const project = getProject(projectId)
  if (!project) throw new Error(tr('Project not found'))
  const nextId = accountId?.trim() ? accountId.trim() : null
  if (nextId && !getAccount(nextId)) throw new Error(tr('Account not found'))
  if (project.account_id === nextId) return project
  const db = getDatabase()
  db.run(`UPDATE projects SET account_id = :account_id WHERE id = :id`, {
    ':account_id': nextId,
    ':id': projectId,
  })
  persistDatabase()
  return getProject(projectId)!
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

/** Move an item to a project + optional tema (null = Quick Item). */
export function moveItem(
  itemId: string,
  projectId: string,
  temaId: string | null,
): Item {
  const item = getItem(itemId)
  const project = getProject(projectId)
  if (!item) throw new Error(tr('Item not found'))
  if (!project) throw new Error(tr('Project not found'))
  if (temaId) {
    const tema = getTema(temaId)
    if (!tema) throw new Error(tr('Topic not found'))
    if (tema.project_id !== projectId) {
      throw new Error(tr('Topic does not belong to target project'))
    }
  }
  if (item.project_id === projectId && item.tema_id === temaId) return item
  stampDocumentFlags({ itemId })
  const db = getDatabase()
  db.run(
    `UPDATE items SET project_id = :project_id, tema_id = :tema_id, updated_at = :updated_at WHERE id = :id`,
    {
      ':project_id': projectId,
      ':tema_id': temaId,
      ':updated_at': nowIso(),
      ':id': itemId,
    },
  )
  persistDatabase()
  return getItem(itemId)!
}

function normalizeAccountKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+s\.?p\.?a\.?\s*$/i, '')
    .replace(/[^a-z0-9]+/g, '')
}

/**
 * Reparent projects stuck under a bogus "Imported" account onto real accounts
 * (match by project name prefix "Account - Project" or similar account names).
 * Removes empty Imported accounts afterward.
 */
export function repairImportedAccounts(): {
  moved: number
  removedAccounts: number
} {
  const db = getDatabase()
  const accounts = allRows(`SELECT * FROM accounts`).map(mapAccount)
  const projects = allRows(`SELECT * FROM projects`).map(mapProject)
  const byKey = new Map<string, Account>()
  for (const a of accounts) {
    if (/^imported$/i.test(a.name.trim())) continue
    byKey.set(normalizeAccountKey(a.name), a)
  }

  let moved = 0
  for (const project of projects) {
    if (!project.account_id) continue
    const account = accounts.find((a) => a.id === project.account_id)
    if (!account || !/^imported$/i.test(account.name.trim())) continue

    let target: Account | undefined
    const dash = project.name.match(/^(.+?)\s+[-–—]\s+/)
    if (dash) {
      target = byKey.get(normalizeAccountKey(dash[1]))
    }
    if (!target) {
      // Fuzzy: project name starts with an account key
      for (const [key, acc] of byKey) {
        if (key.length < 3) continue
        if (normalizeAccountKey(project.name).startsWith(key)) {
          target = acc
          break
        }
      }
    }
    // Prefer Bluarancio for "ISO" / Certificazione under Imported when name hints
    if (!target && /bluarancio|certificazione\s+iso|iso\s+cert/i.test(project.name)) {
      target =
        byKey.get(normalizeAccountKey('Bluarancio')) ||
        byKey.get(normalizeAccountKey('Bluarancio S.p.A.')) ||
        byKey.get(normalizeAccountKey('BLUARANCIO'))
    }
    if (!target) continue
    db.run(`UPDATE projects SET account_id = :account_id WHERE id = :id`, {
      ':account_id': target.id,
      ':id': project.id,
    })
    moved += 1
  }

  let removedAccounts = 0
  const importedLeft = allRows(
    `SELECT a.id AS id FROM accounts a
     WHERE LOWER(TRIM(a.name)) = 'imported'
       AND NOT EXISTS (SELECT 1 FROM projects p WHERE p.account_id = a.id)`,
  )
  for (const row of importedLeft) {
    db.run(`DELETE FROM accounts WHERE id = :id`, { ':id': String(row.id) })
    removedAccounts += 1
  }

  if (moved > 0 || removedAccounts > 0) persistDatabase()
  return { moved, removedAccounts }
}

/**
 * Migrate leftover "SAL" projects (Obsidian _SAL archive wrongly imported as a
 * Bluarancio project) into real `sals` / `sal_entries`, then delete the project.
 */
export function migrateLeftoverSalProjects(): {
  salsCreated: number
  entriesCreated: number
  projectsRemoved: number
  itemsRemoved: number
} {
  const db = getDatabase()
  const projects = allRows(`SELECT * FROM projects`).map(mapProject)
  const salProjects = projects.filter((p) => /^_?sal$/i.test(p.name.trim()))
  if (salProjects.length === 0) {
    return {
      salsCreated: 0,
      entriesCreated: 0,
      projectsRemoved: 0,
      itemsRemoved: 0,
    }
  }

  const realProjects = projects.filter((p) => !/^_?sal$/i.test(p.name.trim()))
  const usedDays = new Set(
    allRows(`SELECT day FROM sals`).map((r) => String(r.day)),
  )

  let salsCreated = 0
  let entriesCreated = 0
  let itemsRemoved = 0

  for (const salProject of salProjects) {
    const items = allRows(
      `SELECT * FROM items WHERE project_id = :id ORDER BY created_at ASC`,
      { ':id': salProject.id },
    ).map(mapItem)
    const temi = allRows(`SELECT * FROM temi WHERE project_id = :id`, {
      ':id': salProject.id,
    }).map(mapTema)

    const docs: Array<{ raw: string; sort: string }> = []
    for (const item of items) {
      docs.push({ raw: item.body || '', sort: item.created_at })
    }
    for (const tema of temi) {
      docs.push({ raw: tema.notes || '', sort: tema.created_at })
    }
    // Prefer body that looks like a SAL doc
    const salDocs = docs.filter(
      (d) =>
        /sal-project-titles/i.test(d.raw) ||
        /##\s+\S/.test(d.raw) ||
        /created_at:\s*\d{4}-\d{2}-\d{2}/i.test(d.raw),
    )
    const toImport = salDocs.length > 0 ? salDocs : docs

    for (const doc of toImport) {
      const parsed = parseSalMarkdown(doc.raw)
      let day = parsed.day
      if (!day) {
        const m = doc.sort.match(/^(\d{4}-\d{2}-\d{2})/)
        day = m ? m[1] : null
      }
      if (!day) continue

      let dayKey = day
      let n = 2
      while (usedDays.has(dayKey)) {
        dayKey = `${day}.${n}`
        n += 1
      }
      usedDays.add(dayKey)

      const salId = uuid()
      const created = `${day}T00:00:00`
      db.run(
        `INSERT INTO sals (id, day, title, body, created_at, updated_at)
         VALUES (:id, :day, :title, :body, :created_at, :updated_at)`,
        {
          ':id': salId,
          ':day': dayKey,
          ':title': `${day} Progress`,
          ':body': parsed.body.slice(0, 20000),
          ':created_at': created,
          ':updated_at': created,
        },
      )
      salsCreated += 1

      let sortOrder = 0
      for (const section of parsed.sections) {
        const projectId = matchProjectIdForSalHeading(
          section.heading,
          realProjects,
        )
        if (!projectId) continue
        // Skip if this project already has a tile on this SAL
        const exists = allRows(
          `SELECT id FROM sal_entries WHERE sal_id = :sal_id AND project_id = :project_id`,
          { ':sal_id': salId, ':project_id': projectId },
        )
        if (exists.length > 0) continue
        const color = SAL_TILE_COLORS[sortOrder % SAL_TILE_COLORS.length]
        db.run(
          `INSERT INTO sal_entries (
            id, sal_id, project_id, hot, think, developments, uat, in_production, closed,
            notes, color, sort_order
          ) VALUES (
            :id, :sal_id, :project_id, :hot, :think, :developments, :uat, :in_production, :closed,
            :notes, :color, :sort_order
          )`,
          {
            ':id': uuid(),
            ':sal_id': salId,
            ':project_id': projectId,
            ':hot': section.flags.hot ? 1 : 0,
            ':think': section.flags.think ? 1 : 0,
            ':developments': section.flags.developments ? 1 : 0,
            ':uat': section.flags.uat ? 1 : 0,
            ':in_production': section.flags.in_production ? 1 : 0,
            ':closed': 0,
            ':notes': section.notes.slice(0, 8000),
            ':color': color,
            ':sort_order': sortOrder,
          },
        )
        entriesCreated += 1
        sortOrder += 1
      }
    }

    itemsRemoved += items.length
    db.run(`UPDATE notes SET project_id = NULL WHERE project_id = :id`, {
      ':id': salProject.id,
    })
    db.run(`DELETE FROM projects WHERE id = :id`, { ':id': salProject.id })
  }

  persistDatabase()
  return {
    salsCreated,
    entriesCreated,
    projectsRemoved: salProjects.length,
    itemsRemoved,
  }
}

export type SchematicTemaSection = {
  /** null = Quick Items (loose). */
  temaId: string | null
  temaTitle: string
  /** Tema type badge; null for Quick Items. */
  temaType: TemaType | null
  /** 1 = top; list badge only when 1. Quick Items use default 2. */
  temaPriority: ItemPriority
  openItems: Item[]
  /** All child items — Tema list color. Empty for Quick Items. */
  itemStatuses: Array<{ status: string }>
}

export type SchematicGroup = {
  project: Project
  accountName: string
  /** Open items grouped under Tema headers (then Quick Items). */
  sections: SchematicTemaSection[]
}

function schematicSectionsForProject(
  project: TreeProject,
  include: (status: string) => boolean,
): SchematicTemaSection[] {
  const sections: SchematicTemaSection[] = []
  for (const tema of project.temi) {
    const openItems = sortItems(
      tema.items.filter((i) => include(i.status)),
      () => tema.stage,
    )
    if (openItems.length === 0) continue
    sections.push({
      temaId: tema.id,
      temaTitle: tema.title,
      temaType: tema.tema_type,
      temaPriority: tema.priority,
      openItems,
      itemStatuses: tema.items.map((i) => ({ status: i.status })),
    })
  }
  const looseOpen = sortItems(
    project.looseItems.filter((i) => include(i.status)),
  )
  if (looseOpen.length > 0) {
    sections.push({
      temaId: null,
      temaTitle: 'Quick Items',
      temaType: null,
      temaPriority: 2,
      openItems: looseOpen,
      itemStatuses: [],
    })
  }
  if (sections.length === 0) return sections
  sections.sort((a, b) => {
    if (a.temaId == null) return 1
    if (b.temaId == null) return -1
    const temaA = project.temi.find((t) => t.id === a.temaId)
    const temaB = project.temi.find((t) => t.id === b.temaId)
    if (temaA && temaB) return compareTemi(temaA, temaB)
    return a.temaTitle.localeCompare(b.temaTitle, undefined, {
      sensitivity: 'base',
    })
  })
  return sections
}

function compareSchematicGroups(a: SchematicGroup, b: SchematicGroup): number {
  if (a.project.hot !== b.project.hot) return a.project.hot ? -1 : 1
  if (a.project.hot && b.project.hot) {
    return compareHotProjects(a.project, b.project)
  }
  return a.project.name.localeCompare(b.project.name, undefined, {
    sensitivity: 'base',
  })
}

/**
 * Pickup sections for a project that has open work: Temi with to do / in
 * progress items first (open items only), then Temi with only suspended items,
 * then Quick Items (open, or suspended when nothing is open there).
 */
function activePickupSections(
  open: SchematicTemaSection[],
  suspended: SchematicTemaSection[],
): SchematicTemaSection[] {
  const openTemaIds = new Set(
    open.filter((s) => s.temaId != null).map((s) => s.temaId),
  )
  const openTemi = open.filter((s) => s.temaId != null)
  const suspendedTemi = suspended.filter(
    (s) => s.temaId != null && !openTemaIds.has(s.temaId),
  )
  const quick =
    open.find((s) => s.temaId == null) ??
    suspended.find((s) => s.temaId == null)
  return [...openTemi, ...suspendedTemi, ...(quick ? [quick] : [])]
}

export type SchematicPickup = {
  /** Projects with ≥1 to do / in progress item (Hot first). */
  active: SchematicGroup[]
  /** Projects with no open item but ≥1 suspended one (Done stays out). */
  inactive: SchematicGroup[]
}

/**
 * Pickup: each project appears once. Any to do / in progress item puts it in
 * `active`; otherwise suspended-only projects go to `inactive` (bottom).
 */
export function listSchematicPickup(): SchematicPickup {
  const active: SchematicGroup[] = []
  const inactive: SchematicGroup[] = []
  const visit = (project: TreeProject, accountName: string) => {
    const open = schematicSectionsForProject(project, isOpenItemStatus)
    const suspended = schematicSectionsForProject(
      project,
      isPickupSuspendedStatus,
    )
    if (open.length > 0) {
      active.push({
        project,
        accountName,
        sections: activePickupSections(open, suspended),
      })
    } else if (suspended.length > 0) {
      inactive.push({ project, accountName, sections: suspended })
    }
  }
  for (const account of listTree()) {
    for (const project of account.projects) visit(project, account.name)
  }
  for (const project of listUnassignedTreeProjects()) visit(project, '')
  active.sort(compareSchematicGroups)
  // Hot alone is not enough: suspended-only projects sort by name.
  inactive.sort((a, b) =>
    a.project.name.localeCompare(b.project.name, undefined, {
      sensitivity: 'base',
    }),
  )
  return { active, inactive }
}

export function getLatestTemaForProject(projectId: string): Tema | null {
  const rows = allRows(
    `SELECT * FROM temi WHERE project_id = :project_id ORDER BY created_at DESC LIMIT 1`,
    { ':project_id': projectId },
  )
  return rows[0] ? mapTema(rows[0]) : null
}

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

export function getSalForDay(day: string): Sal | null {
  const rows = allRows(`SELECT * FROM sals WHERE day = :day`, { ':day': day })
  return rows[0] ? mapSal(rows[0]) : null
}

function todayLocalDay(): string {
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
export function getLatestSalBeforeWithContent(day: string): Sal | null {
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

/**
 * Copy tiles from a previous SAL onto a new one (statuses, notes, colors, order).
 * Skips projects that no longer exist; syncSalEntries fills any new projects after.
 */
export function cloneSalEntriesFrom(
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
  const db = getDatabase()
  let cloned = 0
  for (const entry of source) {
    if (!liveProjectIds.has(entry.project_id)) continue
    if (existing.has(entry.project_id)) continue
    db.run(
      `INSERT INTO sal_entries (
        id, sal_id, project_id, hot, think, developments, uat, in_production, closed,
        notes, color, sort_order
      ) VALUES (
        :id, :sal_id, :project_id, :hot, :think, :developments, :uat, :in_production, :closed,
        :notes, :color, :sort_order
      )`,
      {
        ':id': uuid(),
        ':sal_id': targetSalId,
        ':project_id': entry.project_id,
        ':hot': entry.hot ? 1 : 0,
        ':think': entry.think ? 1 : 0,
        ':developments': entry.developments ? 1 : 0,
        ':uat': entry.uat ? 1 : 0,
        ':in_production': entry.in_production ? 1 : 0,
        ':closed': 0,
        ':notes': entry.notes,
        ':color': entry.color,
        ':sort_order': entry.sort_order,
      },
    )
    cloned += 1
  }
  return cloned
}

/**
 * Fill blank tiles / empty body on target from source (does not overwrite user edits).
 * Field-wise: only copies notes/flags that are empty/false on the target.
 * Returns how many tiles were inserted or updated (+1 if body filled).
 */
export function carryForwardSalContent(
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
  const db = getDatabase()
  for (const dest of listSalEntries(targetSalId)) {
    const src = sourceByProject.get(dest.project_id)
    if (!src || !salEntryHasContent(src)) continue

    const mergedPhase = resolveSalPhase({
      think: dest.think || src.think,
      developments: dest.developments || src.developments,
      uat: dest.uat || src.uat,
      in_production: dest.in_production || src.in_production,
    })
    const phaseFlags = salPhaseFlags(mergedPhase)
    const next = {
      hot: dest.hot || src.hot,
      think: phaseFlags.think,
      developments: phaseFlags.developments,
      uat: phaseFlags.uat,
      in_production: phaseFlags.in_production,
      notes: dest.notes.trim() ? dest.notes : src.notes,
      color: dest.color,
      sort_order: dest.sort_order,
    }
    const same =
      next.hot === dest.hot &&
      next.think === dest.think &&
      next.developments === dest.developments &&
      next.uat === dest.uat &&
      next.in_production === dest.in_production &&
      next.notes === dest.notes
    if (same) continue

    db.run(
      `UPDATE sal_entries SET
        hot = :hot,
        think = :think,
        developments = :developments,
        uat = :uat,
        in_production = :in_production,
        closed = 0,
        notes = :notes,
        color = :color,
        sort_order = :sort_order
      WHERE id = :id`,
      {
        ':id': dest.id,
        ':hot': next.hot ? 1 : 0,
        ':think': next.think ? 1 : 0,
        ':developments': next.developments ? 1 : 0,
        ':uat': next.uat ? 1 : 0,
        ':in_production': next.in_production ? 1 : 0,
        ':notes': next.notes,
        ':color': next.color,
        ':sort_order': next.sort_order,
      },
    )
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
    color: String(r.color || SAL_TILE_COLORS[0]),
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
  const db = getDatabase()
  let i = 0
  const ensure = (project: TreeProject, colorHint?: string) => {
    if (byProject.has(project.id)) return
    const color =
      colorHint || SAL_TILE_COLORS[i % SAL_TILE_COLORS.length]
    i += 1
    db.run(
      `INSERT INTO sal_entries (
        id, sal_id, project_id, hot, think, developments, uat, in_production, closed,
        notes, color, sort_order
      ) VALUES (
        :id, :sal_id, :project_id, :hot, 0, 0, 0, 0, 0, '', :color, :sort_order
      )`,
      {
        ':id': uuid(),
        ':sal_id': salId,
        ':project_id': project.id,
        ':hot': project.hot ? 1 : 0,
        ':color': color,
        ':sort_order': order++,
      },
    )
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
  const next = {
    ...current,
    ...patch,
    think: phaseFlags.think,
    developments: phaseFlags.developments,
    uat: phaseFlags.uat,
    in_production: phaseFlags.in_production,
  }
  getDatabase().run(
    `UPDATE sal_entries SET
      hot = :hot,
      think = :think,
      developments = :developments,
      uat = :uat,
      in_production = :in_production,
      closed = 0,
      notes = :notes,
      color = :color,
      sort_order = :sort_order
     WHERE id = :id`,
    {
      ':id': id,
      ':hot': next.hot ? 1 : 0,
      ':think': next.think ? 1 : 0,
      ':developments': next.developments ? 1 : 0,
      ':uat': next.uat ? 1 : 0,
      ':in_production': next.in_production ? 1 : 0,
      ':notes': next.notes,
      ':color': next.color,
      ':sort_order': next.sort_order,
    },
  )
  persistDatabase()
  const updated = allRows(`SELECT * FROM sal_entries WHERE id = :id`, { ':id': id })
  return mapSalEntry(updated[0]!)
}

function inferNoteKind(title: string, stored: SqlValue | undefined): NoteKind {
  if (
    stored === 'daily' ||
    stored === 'quick' ||
    stored === 'knowledge' ||
    stored === 'question'
  ) {
    return stored
  }
  if (/^\d{4}-\d{2}-\d{2} (Daily Note|Quick Note)$/.test(title)) return 'daily'
  return 'knowledge'
}

function mapNote(r: Record<string, SqlValue>): Note {
  const title = String(r.title)
  return {
    id: String(r.id),
    title,
    body: String(r.body ?? ''),
    project_id: r.project_id == null ? null : String(r.project_id),
    kind: inferNoteKind(title, r.kind),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

function mapLesson(r: Record<string, SqlValue>): Lesson {
  return {
    id: String(r.id),
    title: String(r.title),
    body: String(r.body ?? ''),
    source_item_id: r.source_item_id == null ? null : String(r.source_item_id),
    book_id: r.book_id == null ? null : String(r.book_id),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

/** All notes (daily + knowledge). */
export function listNotes(): Note[] {
  return allRows(`SELECT * FROM notes ORDER BY updated_at DESC`).map(mapNote)
}

/**
 * Notes-page list: every note except today’s Daily Note shell
 * (shown in the textarea above). Includes past dailies, Quick Notes
 * (`kind = 'quick'` from “+ New note” / early-save), knowledge- and
 * question-flagged notes. Empty calendar Daily Note shells are never
 * listed (and should not be persisted — see pruneEmptyCalendarDailyNotes).
 */
export function listPastDailyNotes(): Note[] {
  const today = todayLocalDay()
  const todayShellTitles = new Set(dailyTitlesForDay(today))
  return listNotes().filter((n) => {
    if (todayShellTitles.has(n.title)) return false
    if (isCalendarDailyNoteTitle(n.title) && calendarDailyBodyEmpty(n.body)) {
      return false
    }
    return true
  })
}

export function getNote(id: string): Note | null {
  const rows = allRows(`SELECT * FROM notes WHERE id = :id`, { ':id': id })
  return rows[0] ? mapNote(rows[0]) : null
}

export function createNote(
  title: string,
  body = '',
  project_id: string | null = null,
  kind: NoteKind = 'knowledge',
): Note {
  const id = uuid()
  const created_at = nowIso()
  getDatabase().run(
    `INSERT INTO notes (id, title, body, project_id, kind, created_at, updated_at)
     VALUES (:id, :title, :body, :project_id, :kind, :created_at, :updated_at)`,
    {
      ':id': id,
      ':title': title.trim() || 'Untitled',
      ':body': body,
      ':project_id': project_id,
      ':kind': kind,
      ':created_at': created_at,
      ':updated_at': created_at,
    },
  )
  persistDatabase()
  return getNote(id)!
}

const DAILY_SESSION_KEY = 'twice.dailyNote.sessionDay'
const EPHEMERAL_DAILY_ID_PREFIX = 'ephemeral-daily:'
const CALENDAR_DAILY_TITLE_RE =
  /^\d{4}-\d{2}-\d{2} (Daily Note|Quick Note)$/

function dailyTitlesForDay(day: string): string[] {
  return [`${day} Daily Note`, `${day} Quick Note`]
}

/** True for calendar Daily Note titles (incl. legacy Quick Note). */
export function isCalendarDailyNoteTitle(title: string): boolean {
  return CALENDAR_DAILY_TITLE_RE.test(title)
}

function calendarDailyBodyEmpty(body: string): boolean {
  return !body.trim()
}

function makeEphemeralDailyNote(day: string): Note {
  const created_at = nowIso()
  return {
    id: `${EPHEMERAL_DAILY_ID_PREFIX}${day}`,
    title: tr('{0} Daily Note', day),
    body: '',
    project_id: null,
    kind: 'daily',
    created_at,
    updated_at: created_at,
  }
}

/** Find a persisted calendar Daily Note for a day, if any. */
function findDailyNoteForDay(day: string): Note | null {
  for (const candidate of dailyTitlesForDay(day)) {
    const byTitle = allRows(
      `SELECT * FROM notes WHERE title = :title ORDER BY created_at ASC LIMIT 1`,
      { ':title': candidate },
    )
    if (byTitle[0]) {
      const note = mapNote(byTitle[0])
      if (note.kind !== 'daily') {
        getDatabase().run(
          `UPDATE notes SET kind = 'daily' WHERE id = :id`,
          { ':id': note.id },
        )
        persistDatabase()
        return { ...note, kind: 'daily' }
      }
      return note
    }
  }

  // Fallback: same calendar day + Daily/Quick title only (not “+ New note”
  // timestamps like “YYYY-MM-DD HH:MM”).
  const byKind = allRows(
    `SELECT * FROM notes
     WHERE kind = 'daily' AND substr(title, 1, 10) = :day
     ORDER BY created_at ASC`,
    { ':day': day },
  )
  for (const row of byKind) {
    const note = mapNote(row)
    if (isCalendarDailyNoteTitle(note.title)) return note
  }
  return null
}

/**
 * Delete empty calendar Daily Note shells so they never linger in the list.
 * Ordinary “+ New note” rows (non-calendar titles) are left alone.
 */
export function pruneEmptyCalendarDailyNotes(): number {
  const rows = allRows(`SELECT * FROM notes`)
  let removed = 0
  for (const row of rows) {
    const note = mapNote(row)
    if (!isCalendarDailyNoteTitle(note.title)) continue
    if (!calendarDailyBodyEmpty(note.body)) continue
    getDatabase().run(`DELETE FROM notes WHERE id = :id`, { ':id': note.id })
    removed += 1
  }
  if (removed) persistDatabase()
  return removed
}

/**
 * Today’s / that day’s Daily Note for the editor.
 * Empty days are not written to the DB — returns an ephemeral shell.
 */
export function getOrCreateDailyNoteForDay(day: string): {
  note: Note
  created: boolean
} {
  const existing = findDailyNoteForDay(day)
  if (existing) {
    if (calendarDailyBodyEmpty(existing.body)) {
      // Legacy empty shells: drop and expose an ephemeral editor shell.
      deleteNote(existing.id)
      return { note: makeEphemeralDailyNote(day), created: false }
    }
    return { note: existing, created: false }
  }
  return { note: makeEphemeralDailyNote(day), created: false }
}

/**
 * Today’s Daily Note: one per local day.
 * Also available as getOrCreateTodayQuickNote for older call sites.
 */
export function getOrCreateTodayQuickNote(): { note: Note; created: boolean } {
  return getOrCreateDailyNoteForDay(todayLocalDay())
}

/**
 * Autosave for the calendar Daily Note textarea.
 * Creates the row on first non-empty body; deletes when cleared to empty.
 */
export function saveCalendarDailyNoteBody(
  day: string,
  body: string,
): { note: Note; deleted: boolean } {
  const existing = findDailyNoteForDay(day)
  if (calendarDailyBodyEmpty(body)) {
    if (existing) deleteNote(existing.id)
    return { note: makeEphemeralDailyNote(day), deleted: Boolean(existing) }
  }
  if (existing) {
    return { note: updateNote(existing.id, { body }), deleted: false }
  }
  return {
    note: createNote(`${day} Daily Note`, body, null, 'daily'),
    deleted: false,
  }
}

export function saveTodayDailyNoteBody(body: string): {
  note: Note
  deleted: boolean
} {
  return saveCalendarDailyNoteBody(todayLocalDay(), body)
}

/**
 * End-of-day roll: if the local calendar day changed since last session,
 * keep a contentful previous Daily Note and open today’s editor shell
 * (ephemeral until typed). Empty shells are pruned, never listed.
 * Call on boot and when opening Notes.
 */
export function rollDailyNoteIfNeeded(): {
  rolled: boolean
  fromDay: string | null
  toDay: string
  note: Note
} {
  const today = todayLocalDay()
  let last: string | null = null
  try {
    last = localStorage.getItem(DAILY_SESSION_KEY)
  } catch {
    /* ignore */
  }

  pruneEmptyCalendarDailyNotes()

  if (last && last !== today) {
    // Contentful previous day stays in the Notes list; empty was pruned.
    const { note } = getOrCreateDailyNoteForDay(today)
    try {
      localStorage.setItem(DAILY_SESSION_KEY, today)
    } catch {
      /* ignore */
    }
    return { rolled: true, fromDay: last, toDay: today, note }
  }

  const { note } = getOrCreateDailyNoteForDay(today)
  try {
    localStorage.setItem(DAILY_SESSION_KEY, today)
  } catch {
    /* ignore */
  }
  return { rolled: false, fromDay: null, toDay: today, note }
}

export function updateNote(
  id: string,
  patch: Partial<Pick<Note, 'title' | 'body' | 'project_id' | 'kind'>>,
): Note {
  const current = getNote(id)
  if (!current) throw new Error(tr('Note not found'))
  const next = { ...current, ...patch, updated_at: nowIso() }
  getDatabase().run(
    `UPDATE notes SET title = :title, body = :body, project_id = :project_id, kind = :kind, updated_at = :updated_at WHERE id = :id`,
    {
      ':id': id,
      ':title': next.title,
      ':body': next.body,
      ':project_id': next.project_id,
      ':kind': next.kind,
      ':updated_at': next.updated_at,
    },
  )
  persistDatabase()
  return getNote(id)!
}

/** Delete a single note (and its imported documents). */
export function deleteNote(id: string): void {
  if (!getNote(id)) throw new Error(tr('Note not found'))
  const db = getDatabase()
  db.run(`DELETE FROM note_documents WHERE note_id = :id`, { ':id': id })
  db.run(`DELETE FROM notes WHERE id = :id`, { ':id': id })
  persistDatabase()
}

export function listLessons(): Lesson[] {
  return allRows(`SELECT * FROM lessons ORDER BY updated_at DESC`).map(mapLesson)
}

export function getLesson(id: string): Lesson | null {
  const rows = allRows(`SELECT * FROM lessons WHERE id = :id`, { ':id': id })
  return rows[0] ? mapLesson(rows[0]) : null
}

export const UNTITLED_LESSON = 'Untitled page'

export function createLesson(input: {
  title: string
  body?: string
  source_item_id?: string | null
  book_id?: string | null
}): Lesson {
  const id = uuid()
  const created_at = nowIso()
  getDatabase().run(
    `INSERT INTO lessons (id, title, body, source_item_id, book_id, created_at, updated_at)
     VALUES (:id, :title, :body, :source_item_id, :book_id, :created_at, :updated_at)`,
    {
      ':id': id,
      ':title': input.title.trim() || UNTITLED_LESSON,
      ':body': input.body ?? '',
      ':source_item_id': input.source_item_id ?? null,
      ':book_id': input.book_id ?? null,
      ':created_at': created_at,
      ':updated_at': created_at,
    },
  )
  persistDatabase()
  return getLesson(id)!
}

export function updateLesson(
  id: string,
  patch: Partial<Pick<Lesson, 'title' | 'body' | 'book_id'>>,
): Lesson {
  const current = getLesson(id)
  if (!current) throw new Error(tr('Page not found'))
  const next = { ...current, ...patch, updated_at: nowIso() }
  getDatabase().run(
    `UPDATE lessons SET title = :title, body = :body, book_id = :book_id, updated_at = :updated_at WHERE id = :id`,
    {
      ':id': id,
      ':title': next.title,
      ':body': next.body,
      ':book_id': next.book_id,
      ':updated_at': next.updated_at,
    },
  )
  persistDatabase()
  return getLesson(id)!
}

function mapBook(r: Record<string, SqlValue>): Book {
  return {
    id: String(r.id),
    title: String(r.title),
    color: String(r.color || ACCOUNT_COLORS[7]),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

export function listBooks(): Book[] {
  return allRows(`SELECT * FROM books ORDER BY title COLLATE NOCASE`).map(mapBook)
}

export function createBook(title: string): Book {
  const id = uuid()
  const now = nowIso()
  getDatabase().run(
    `INSERT INTO books (id, title, created_at, updated_at)
     VALUES (:id, :title, :now, :now)`,
    { ':id': id, ':title': title.trim() || 'Untitled book', ':now': now },
  )
  persistDatabase()
  return mapBook(allRows(`SELECT * FROM books WHERE id = :id`, { ':id': id })[0])
}

export function renameBook(id: string, title: string): void {
  const t = title.trim()
  if (!t) return
  getDatabase().run(
    `UPDATE books SET title = :t, updated_at = :now WHERE id = :id`,
    { ':id': id, ':t': t, ':now': nowIso() },
  )
  persistDatabase()
}

export function setBookColor(id: string, color: string): void {
  getDatabase().run(
    `UPDATE books SET color = :color, updated_at = :now WHERE id = :id`,
    { ':id': id, ':color': color, ':now': nowIso() },
  )
  persistDatabase()
}

/** Delete a Book; its lessons are kept and become ungrouped. */
export function deleteBook(id: string): void {
  const db = getDatabase()
  db.run(`UPDATE lessons SET book_id = NULL WHERE book_id = :id`, { ':id': id })
  db.run(`DELETE FROM books WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Delete a lesson copy (source item is left untouched). */
export function deleteLesson(id: string): void {
  if (!getLesson(id)) throw new Error(tr('Page not found'))
  getDatabase().run(`DELETE FROM lessons WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Editable copy of an item under Learn (Edu). */
export function markItemAsLesson(item: Item): Lesson {
  return createLesson({
    title: item.title,
    body: item.body,
    source_item_id: item.id,
  })
}

/** Copy a note into Books as an editable page. The note stays where it is. */
export function copyNoteToLesson(note: Note): Lesson {
  return createLesson({
    title: note.title,
    body: note.body,
  })
}

function mapOfficeDay(r: Record<string, SqlValue>): OfficeDay {
  return {
    day: String(r.day),
    arrived_at: String(r.arrived_at),
    leave_minutes: r.leave_minutes == null ? null : Number(r.leave_minutes),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

export function getOfficeDay(day: string): OfficeDay | null {
  const rows = allRows(`SELECT * FROM office_days WHERE day = :day`, {
    ':day': day,
  })
  return rows[0] ? mapOfficeDay(rows[0]) : null
}

export function getTodayOfficeDay(): OfficeDay | null {
  return getOfficeDay(todayLocalDay())
}

/**
 * Upsert office arrival for the arrival’s calendar day.
 * Does not create time_entries — Calendar markers only.
 */
export function upsertOfficeArrival(
  arrivedAt: string,
  leaveMinutes: number,
): OfficeDay {
  const arrived_at = normalizeOfficeArrivalInput(arrivedAt)
  if (!arrived_at) throw new Error(tr('Arrival time required'))
  const day = dayOfLocalDateTime(arrived_at)
  const existing = getOfficeDay(day)
  const updated_at = nowIso()
  if (existing) {
    getDatabase().run(
      `UPDATE office_days SET arrived_at = :arrived_at, leave_minutes = :leave_minutes, updated_at = :updated_at WHERE day = :day`,
      {
        ':day': day,
        ':arrived_at': arrived_at,
        ':leave_minutes': leaveMinutes,
        ':updated_at': updated_at,
      },
    )
    persistDatabase()
    return getOfficeDay(day)!
  }
  const created_at = updated_at
  getDatabase().run(
    `INSERT INTO office_days (day, arrived_at, leave_minutes, created_at, updated_at)
     VALUES (:day, :arrived_at, :leave_minutes, :created_at, :updated_at)`,
    {
      ':day': day,
      ':arrived_at': arrived_at,
      ':leave_minutes': leaveMinutes,
      ':created_at': created_at,
      ':updated_at': updated_at,
    },
  )
  persistDatabase()
  return getOfficeDay(day)!
}

/** Remove office arrival for a calendar day (markers only). */
export function deleteOfficeDay(day: string): void {
  getDatabase().run(`DELETE FROM office_days WHERE day = :day`, { ':day': day })
  persistDatabase()
}

/**
 * Office days whose arrival day falls in [fromDay, toDay] (inclusive YYYY-MM-DD).
 * Callers that need leave spillover should widen the fromDay by one day.
 */
export function listOfficeDaysBetween(
  fromDay: string,
  toDay: string,
): OfficeDay[] {
  return allRows(
    `SELECT * FROM office_days
     WHERE day >= :fromDay AND day <= :toDay
     ORDER BY day ASC`,
    { ':fromDay': fromDay, ':toDay': toDay },
  ).map(mapOfficeDay)
}

// ——— Item relations (related / depends on) ———

/** Drop every relation that involves one of these items. */
function deleteRelationsForItems(itemIds: string[]): void {
  if (itemIds.length === 0) return
  const db = getDatabase()
  for (const id of itemIds) {
    db.run(
      `DELETE FROM item_relations WHERE item_a_id = :id OR item_b_id = :id`,
      { ':id': id },
    )
  }
}

function modeFromRow(
  row: Record<string, SqlValue>,
  itemId: string,
): ItemRelationMode {
  if (String(row.kind) === 'related') return 'related'
  return String(row.item_a_id) === itemId ? 'depends_on' : 'blocks'
}

/** Relations of an item, with the other item resolved (same project only). */
export function listItemRelations(itemId: string): ItemRelation[] {
  const rows = allRows(
    `SELECT * FROM item_relations
     WHERE item_a_id = :id OR item_b_id = :id
     ORDER BY created_at ASC`,
    { ':id': itemId },
  )
  const out: ItemRelation[] = []
  for (const row of rows) {
    const otherId =
      String(row.item_a_id) === itemId
        ? String(row.item_b_id)
        : String(row.item_a_id)
    const other = getItem(otherId)
    if (!other) continue
    out.push({
      id: String(row.id),
      mode: modeFromRow(row, itemId),
      other,
      created_at: String(row.created_at),
    })
  }
  return out
}

function relationPairExists(aId: string, bId: string): boolean {
  return (
    oneRow(
      `SELECT 1 AS x FROM item_relations
       WHERE (item_a_id = :a AND item_b_id = :b)
          OR (item_a_id = :b AND item_b_id = :a)`,
      { ':a': aId, ':b': bId },
    ) != null
  )
}

/** Columns to store for `mode` seen from `itemId` toward `otherId`. */
function relationColumns(
  itemId: string,
  otherId: string,
  mode: ItemRelationMode,
): { a: string; b: string; kind: 'related' | 'depends_on' } {
  if (mode === 'related') {
    const [a, b] = itemId < otherId ? [itemId, otherId] : [otherId, itemId]
    return { a, b, kind: 'related' }
  }
  if (mode === 'depends_on') return { a: itemId, b: otherId, kind: 'depends_on' }
  return { a: otherId, b: itemId, kind: 'depends_on' }
}

/**
 * Link two items of the same project. `mode` is read from `itemId`:
 * related, depends_on (this depends on other) or blocks (other depends on this).
 */
export function addItemRelation(
  itemId: string,
  otherId: string,
  mode: ItemRelationMode = 'related',
): ItemRelation {
  if (itemId === otherId) throw new Error(tr('An Item cannot relate to itself'))
  const item = getItem(itemId)
  const other = getItem(otherId)
  if (!item || !other) throw new Error(tr('Item not found'))
  if (item.project_id !== other.project_id) {
    throw new Error(tr('Items must belong to the same project'))
  }
  if (relationPairExists(itemId, otherId)) {
    throw new Error(tr('These Items are already related'))
  }
  const { a, b, kind } = relationColumns(itemId, otherId, mode)
  const id = uuid()
  const created_at = nowIso()
  getDatabase().run(
    `INSERT INTO item_relations (id, item_a_id, item_b_id, kind, created_at)
     VALUES (:id, :a, :b, :kind, :created_at)`,
    { ':id': id, ':a': a, ':b': b, ':kind': kind, ':created_at': created_at },
  )
  persistDatabase()
  return { id, mode, other, created_at }
}

/** Change how `itemId` relates to the other side of an existing relation. */
export function updateItemRelationMode(
  relationId: string,
  itemId: string,
  mode: ItemRelationMode,
): void {
  const row = oneRow(`SELECT * FROM item_relations WHERE id = :id`, {
    ':id': relationId,
  })
  if (!row) throw new Error(tr('Relation not found'))
  const otherId =
    String(row.item_a_id) === itemId
      ? String(row.item_b_id)
      : String(row.item_a_id)
  const { a, b, kind } = relationColumns(itemId, otherId, mode)
  getDatabase().run(
    `UPDATE item_relations SET item_a_id = :a, item_b_id = :b, kind = :kind
     WHERE id = :id`,
    { ':id': relationId, ':a': a, ':b': b, ':kind': kind },
  )
  persistDatabase()
}

export function deleteItemRelation(relationId: string): void {
  getDatabase().run(`DELETE FROM item_relations WHERE id = :id`, {
    ':id': relationId,
  })
  persistDatabase()
}

// ——— Entity links (URLs + local paths) ———

export function listEntityLinks(
  ownerKind: EntityLinkOwnerKind,
  ownerId: string,
  linkKind?: EntityLinkKind,
): EntityLink[] {
  if (linkKind) {
    return allRows(
      `SELECT * FROM entity_links
       WHERE owner_kind = :ok AND owner_id = :oid AND link_kind = :lk
       ORDER BY sort_order ASC, created_at ASC`,
      { ':ok': ownerKind, ':oid': ownerId, ':lk': linkKind },
    ).map(mapEntityLink)
  }
  return allRows(
    `SELECT * FROM entity_links
     WHERE owner_kind = :ok AND owner_id = :oid
     ORDER BY link_kind ASC, sort_order ASC, created_at ASC`,
    { ':ok': ownerKind, ':oid': ownerId },
  ).map(mapEntityLink)
}

function nextLinkSortOrder(
  ownerKind: EntityLinkOwnerKind,
  ownerId: string,
  linkKind: EntityLinkKind,
): number {
  const row = oneRow(
    `SELECT COALESCE(MAX(sort_order), -1) AS m FROM entity_links
     WHERE owner_kind = :ok AND owner_id = :oid AND link_kind = :lk`,
    { ':ok': ownerKind, ':oid': ownerId, ':lk': linkKind },
  )
  return Number(row?.m ?? -1) + 1
}

/** Keep projects.gitlab_url aligned with the first project URL (export compat). */
function syncProjectGitlabUrlFromLinks(projectId: string): void {
  const first = listEntityLinks('project', projectId, 'url').find(
    (l) => l.value.trim().length > 0,
  )
  const gitlab_url = first?.value.trim() || null
  const db = getDatabase()
  db.run(`UPDATE projects SET gitlab_url = :gitlab_url WHERE id = :id`, {
    ':id': projectId,
    ':gitlab_url': gitlab_url,
  })
}

const LINK_SWITCH = {
  url: { column: 'urls_on', flag: 'project_urls' },
  path: { column: 'paths_on', flag: 'project_local_paths' },
} as const

/** Whether a Topic or an Item shows its URLs or Local paths: its own choice, else the project's. */
export function linksOn(
  kind: DocumentOwnerKind,
  id: string,
  linkKind: EntityLinkKind,
): boolean {
  const { column, flag } = LINK_SWITCH[linkKind]
  const row = oneRow(
    `SELECT project_id, ${column} AS own FROM ${ownerTable(kind)} WHERE id = :id`,
    { ':id': id },
  )
  if (!row) return false
  if (row.own != null) return Boolean(Number(row.own))
  const project = getProject(String(row.project_id))
  return project ? Boolean(getProjectConfig(project)[flag]) : true
}

export function setLinksOn(
  kind: DocumentOwnerKind,
  id: string,
  linkKind: EntityLinkKind,
  on: boolean,
): void {
  getDatabase().run(
    `UPDATE ${ownerTable(kind)} SET ${LINK_SWITCH[linkKind].column} = :on WHERE id = :id`,
    { ':on': on ? 1 : 0, ':id': id },
  )
  persistDatabase()
}

export function addEntityLink(
  ownerKind: EntityLinkOwnerKind,
  ownerId: string,
  linkKind: EntityLinkKind,
  value = '',
): EntityLink {
  // What is added must also show, even where the section was turned off.
  if (ownerKind !== 'project' && !linksOn(ownerKind, ownerId, linkKind)) {
    setLinksOn(ownerKind, ownerId, linkKind, true)
  }
  const db = getDatabase()
  const id = uuid()
  const created_at = nowIso()
  const sort_order = nextLinkSortOrder(ownerKind, ownerId, linkKind)
  db.run(
    `INSERT INTO entity_links (id, owner_kind, owner_id, link_kind, value, title, sort_order, created_at)
     VALUES (:id, :ok, :oid, :lk, :value, '', :sort_order, :created_at)`,
    {
      ':id': id,
      ':ok': ownerKind,
      ':oid': ownerId,
      ':lk': linkKind,
      ':value': value,
      ':sort_order': sort_order,
      ':created_at': created_at,
    },
  )
  if (ownerKind === 'project' && linkKind === 'url') {
    syncProjectGitlabUrlFromLinks(ownerId)
  }
  persistDatabase()
  return listEntityLinks(ownerKind, ownerId).find((l) => l.id === id)!
}

export function updateEntityLink(
  id: string,
  patch: { value?: string; title?: string },
): EntityLink {
  const current = oneRow(`SELECT * FROM entity_links WHERE id = :id`, {
    ':id': id,
  })
  if (!current) throw new Error(tr('Link not found'))
  const link = mapEntityLink(current)
  const value = patch.value !== undefined ? patch.value : link.value
  const title = patch.title !== undefined ? patch.title : link.title
  const db = getDatabase()
  db.run(`UPDATE entity_links SET value = :value, title = :title WHERE id = :id`, {
    ':id': id,
    ':value': value,
    ':title': title,
  })
  if (link.owner_kind === 'project' && link.link_kind === 'url') {
    syncProjectGitlabUrlFromLinks(link.owner_id)
  }
  persistDatabase()
  return mapEntityLink(
    oneRow(`SELECT * FROM entity_links WHERE id = :id`, { ':id': id })!,
  )
}

export function deleteEntityLink(id: string): void {
  const current = oneRow(`SELECT * FROM entity_links WHERE id = :id`, {
    ':id': id,
  })
  if (!current) return
  const link = mapEntityLink(current)
  const db = getDatabase()
  db.run(`DELETE FROM entity_links WHERE id = :id`, { ':id': id })
  if (link.owner_kind === 'project' && link.link_kind === 'url') {
    syncProjectGitlabUrlFromLinks(link.owner_id)
  }
  persistDatabase()
}

// ——— Project documents (local import) ———

export function listProjectDocuments(projectId: string): ProjectDocument[] {
  return allRows(
    `SELECT * FROM project_documents
     WHERE project_id = :pid
     ORDER BY created_at DESC, name COLLATE NOCASE`,
    { ':pid': projectId },
  ).map(mapProjectDocument)
}

export function getProjectDocument(id: string): ProjectDocument | null {
  const row = oneRow(`SELECT * FROM project_documents WHERE id = :id`, {
    ':id': id,
  })
  return row ? mapProjectDocument(row) : null
}

export function importProjectDocument(input: {
  project_id: string
  name: string
  mime?: string
  content_b64: string
  size_bytes: number
}): ProjectDocument {
  if (!getProject(input.project_id)) throw new Error(tr('Project not found'))
  if (input.size_bytes > MAX_PROJECT_DOCUMENT_BYTES) {
    throw new Error(
      tr('File too large (max {0} MB)', Math.round(MAX_PROJECT_DOCUMENT_BYTES / (1024 * 1024))),
    )
  }
  const db = getDatabase()
  const id = uuid()
  const created_at = nowIso()
  const name = input.name.trim() || 'document'
  db.run(
    `INSERT INTO project_documents
      (id, project_id, name, mime, content_b64, size_bytes, created_at)
     VALUES (:id, :project_id, :name, :mime, :content_b64, :size_bytes, :created_at)`,
    {
      ':id': id,
      ':project_id': input.project_id,
      ':name': name,
      ':mime': input.mime?.trim() || 'application/octet-stream',
      ':content_b64': input.content_b64,
      ':size_bytes': input.size_bytes,
      ':created_at': created_at,
    },
  )
  persistDatabase()
  return getProjectDocument(id)!
}

export function deleteProjectDocument(id: string): void {
  if (!getProjectDocument(id)) return
  const db = getDatabase()
  db.run(`DELETE FROM project_documents WHERE id = :id`, { ':id': id })
  persistDatabase()
}

// ——— Note documents (local import) ———

export function listNoteDocuments(noteId: string): NoteDocument[] {
  return allRows(
    `SELECT * FROM note_documents
     WHERE note_id = :nid
     ORDER BY created_at DESC, name COLLATE NOCASE`,
    { ':nid': noteId },
  ).map(mapNoteDocument)
}

export function getNoteDocument(id: string): NoteDocument | null {
  const row = oneRow(`SELECT * FROM note_documents WHERE id = :id`, {
    ':id': id,
  })
  return row ? mapNoteDocument(row) : null
}

export function importNoteDocument(input: {
  note_id: string
  name: string
  mime?: string
  content_b64: string
  size_bytes: number
}): NoteDocument {
  if (!getNote(input.note_id)) throw new Error(tr('Note not found'))
  if (input.size_bytes > MAX_NOTE_DOCUMENT_BYTES) {
    throw new Error(
      tr('File too large (max {0} MB)', Math.round(MAX_NOTE_DOCUMENT_BYTES / (1024 * 1024))),
    )
  }
  const db = getDatabase()
  const id = uuid()
  const created_at = nowIso()
  const name = input.name.trim() || 'document'
  db.run(
    `INSERT INTO note_documents
      (id, note_id, name, mime, content_b64, size_bytes, created_at)
     VALUES (:id, :note_id, :name, :mime, :content_b64, :size_bytes, :created_at)`,
    {
      ':id': id,
      ':note_id': input.note_id,
      ':name': name,
      ':mime': input.mime?.trim() || 'application/octet-stream',
      ':content_b64': input.content_b64,
      ':size_bytes': input.size_bytes,
      ':created_at': created_at,
    },
  )
  persistDatabase()
  return getNoteDocument(id)!
}

export function deleteNoteDocument(id: string): void {
  if (!getNoteDocument(id)) return
  const db = getDatabase()
  db.run(`DELETE FROM note_documents WHERE id = :id`, { ':id': id })
  persistDatabase()
}

// ——— Documents of Topics and Items ———

/**
 * Give the Topics and Items without a choice of their own what their Project
 * shows now, so a later change to the Project (or a move) leaves them alone.
 */
function stampDocumentFlags(
  only: { projectId?: string; temaId?: string; itemId?: string } = {},
): void {
  const db = getDatabase()
  const stamp = (table: 'temi' | 'items', where: string, id: string) => {
    for (const row of allRows(
      `SELECT DISTINCT project_id FROM ${table} WHERE documents_on IS NULL AND ${where}`,
      { ':id': id },
    )) {
      const project = getProject(String(row.project_id))
      if (!project) continue
      const on = getProjectConfig(project).project_documents ? 1 : 0
      db.run(
        `UPDATE ${table} SET documents_on = :on
         WHERE documents_on IS NULL AND project_id = :project AND ${where}`,
        { ':on': on, ':project': project.id, ':id': id },
      )
    }
  }
  if (only.itemId) stamp('items', 'id = :id', only.itemId)
  else if (only.temaId) {
    stamp('temi', 'id = :id', only.temaId)
    stamp('items', 'tema_id = :id', only.temaId)
  } else if (only.projectId) {
    stamp('temi', 'project_id = :id', only.projectId)
    stamp('items', 'project_id = :id', only.projectId)
  } else {
    stamp('temi', ':id = :id', '')
    stamp('items', ':id = :id', '')
  }
}

const ownerTable = (kind: DocumentOwnerKind) =>
  kind === 'tema' ? 'temi' : 'items'

/** Whether a Topic or an Item shows its Documents section. */
export function documentsOn(kind: DocumentOwnerKind, id: string): boolean {
  const row = oneRow(
    `SELECT project_id, documents_on FROM ${ownerTable(kind)} WHERE id = :id`,
    { ':id': id },
  )
  if (!row) return false
  if (row.documents_on != null) return Boolean(Number(row.documents_on))
  const project = getProject(String(row.project_id))
  return project ? Boolean(getProjectConfig(project).project_documents) : false
}

export function setDocumentsOn(
  kind: DocumentOwnerKind,
  id: string,
  on: boolean,
): void {
  getDatabase().run(
    `UPDATE ${ownerTable(kind)} SET documents_on = :on WHERE id = :id`,
    { ':on': on ? 1 : 0, ':id': id },
  )
  persistDatabase()
}

function mapEntityDocument(r: Record<string, SqlValue>): EntityDocument {
  return {
    id: String(r.id),
    owner_kind: String(r.owner_kind) as DocumentOwnerKind,
    owner_id: String(r.owner_id),
    name: String(r.name),
    mime: String(r.mime ?? 'application/octet-stream'),
    content_b64: String(r.content_b64 ?? ''),
    size_bytes: Number(r.size_bytes ?? 0),
    created_at: String(r.created_at),
  }
}

export function listEntityDocuments(
  kind: DocumentOwnerKind,
  ownerId: string,
): EntityDocument[] {
  return allRows(
    `SELECT * FROM entity_documents
     WHERE owner_kind = :kind AND owner_id = :id
     ORDER BY created_at DESC, name`,
    { ':kind': kind, ':id': ownerId },
  ).map(mapEntityDocument)
}

export function getEntityDocument(id: string): EntityDocument | null {
  const row = oneRow(`SELECT * FROM entity_documents WHERE id = :id`, {
    ':id': id,
  })
  return row ? mapEntityDocument(row) : null
}

export function importEntityDocument(input: {
  owner_kind: DocumentOwnerKind
  owner_id: string
  name: string
  mime?: string
  content_b64: string
  size_bytes: number
}): EntityDocument {
  if (input.owner_kind === 'tema' && !getTema(input.owner_id))
    throw new Error(tr('Topic not found'))
  if (input.owner_kind === 'item' && !getItem(input.owner_id))
    throw new Error(tr('Item not found'))
  if (input.size_bytes > MAX_PROJECT_DOCUMENT_BYTES) {
    throw new Error(
      tr('File too large (max {0} MB)', Math.round(MAX_PROJECT_DOCUMENT_BYTES / (1024 * 1024))),
    )
  }
  const id = uuid()
  getDatabase().run(
    `INSERT INTO entity_documents
      (id, owner_kind, owner_id, name, mime, content_b64, size_bytes, created_at)
     VALUES (:id, :kind, :owner, :name, :mime, :content_b64, :size_bytes, :created_at)`,
    {
      ':id': id,
      ':kind': input.owner_kind,
      ':owner': input.owner_id,
      ':name': input.name.trim() || 'document',
      ':mime': input.mime?.trim() || 'application/octet-stream',
      ':content_b64': input.content_b64,
      ':size_bytes': input.size_bytes,
      ':created_at': nowIso(),
    },
  )
  persistDatabase()
  return getEntityDocument(id)!
}

export function deleteEntityDocument(id: string): void {
  getDatabase().run(`DELETE FROM entity_documents WHERE id = :id`, { ':id': id })
  persistDatabase()
}

function deleteEntityDocuments(kind: DocumentOwnerKind, ownerIds: string[]): void {
  for (const id of ownerIds) {
    getDatabase().run(
      `DELETE FROM entity_documents WHERE owner_kind = :kind AND owner_id = :id`,
      { ':kind': kind, ':id': id },
    )
  }
}

// ——— Documents page ———

/** Every imported document of the vault, newest first. Contents are not loaded. */
export function listDocumentArchive(): ArchivedDocument[] {
  return allRows(
    `SELECT d.id, 'project' AS source, p.id AS owner_id, p.name AS owner_title,
            p.id AS project_id, p.name AS project_name, p.archived,
            d.name, d.size_bytes, d.created_at
       FROM project_documents d JOIN projects p ON p.id = d.project_id
     UNION ALL
     SELECT d.id, 'tema', t.id, t.title, p.id, p.name, p.archived,
            d.name, d.size_bytes, d.created_at
       FROM entity_documents d
       JOIN temi t ON d.owner_kind = 'tema' AND t.id = d.owner_id
       JOIN projects p ON p.id = t.project_id
     UNION ALL
     SELECT d.id, 'item', i.id, i.title, p.id, p.name, p.archived,
            d.name, d.size_bytes, d.created_at
       FROM entity_documents d
       JOIN items i ON d.owner_kind = 'item' AND i.id = d.owner_id
       JOIN projects p ON p.id = i.project_id
     UNION ALL
     SELECT d.id, 'note', n.id, n.title, NULL, NULL, 0,
            d.name, d.size_bytes, d.created_at
       FROM note_documents d JOIN notes n ON n.id = d.note_id
     UNION ALL
     SELECT d.id, 'loose', '', '', NULL, NULL, 0,
            d.name, d.size_bytes, d.created_at
       FROM loose_documents d
     ORDER BY 10 DESC, 8`,
  ).map((r) => ({
    id: String(r.id),
    source: String(r.source) as ArchivedDocument['source'],
    owner_id: String(r.owner_id),
    owner_title: String(r.owner_title ?? ''),
    project_id: r.project_id == null ? null : String(r.project_id),
    project_name: r.project_name == null ? null : String(r.project_name),
    archived: Boolean(Number(r.archived)),
    name: String(r.name),
    size_bytes: Number(r.size_bytes ?? 0),
    created_at: String(r.created_at),
  }))
}

// ——— Loose documents (imported from the Documents page) ———

export function getLooseDocument(id: string): LooseDocument | null {
  const r = oneRow(`SELECT * FROM loose_documents WHERE id = :id`, { ':id': id })
  return r
    ? {
        id: String(r.id),
        name: String(r.name),
        mime: String(r.mime ?? 'application/octet-stream'),
        content_b64: String(r.content_b64 ?? ''),
        size_bytes: Number(r.size_bytes ?? 0),
        created_at: String(r.created_at),
      }
    : null
}

export function importLooseDocument(input: {
  name: string
  mime?: string
  content_b64: string
  size_bytes: number
}): LooseDocument {
  if (input.size_bytes > MAX_PROJECT_DOCUMENT_BYTES) {
    throw new Error(
      tr('File too large (max {0} MB)', Math.round(MAX_PROJECT_DOCUMENT_BYTES / (1024 * 1024))),
    )
  }
  const id = uuid()
  getDatabase().run(
    `INSERT INTO loose_documents (id, name, mime, content_b64, size_bytes, created_at)
     VALUES (:id, :name, :mime, :content_b64, :size_bytes, :created_at)`,
    {
      ':id': id,
      ':name': input.name.trim() || 'document',
      ':mime': input.mime?.trim() || 'application/octet-stream',
      ':content_b64': input.content_b64,
      ':size_bytes': input.size_bytes,
      ':created_at': nowIso(),
    },
  )
  persistDatabase()
  return getLooseDocument(id)!
}

export function deleteLooseDocument(id: string): void {
  getDatabase().run(`DELETE FROM loose_documents WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Everything a loose document can be linked to (archived projects excluded). */
export function listDocumentTargets(): DocumentTarget[] {
  return allRows(
    `SELECT 'project' AS kind, id, name AS title, '' AS context
       FROM projects WHERE archived = 0
     UNION ALL
     SELECT 'tema', t.id, t.title, p.name
       FROM temi t JOIN projects p ON p.id = t.project_id AND p.archived = 0
     UNION ALL
     SELECT 'item', i.id, i.title,
            p.name || COALESCE(' › ' || t.title, '')
       FROM items i JOIN projects p ON p.id = i.project_id AND p.archived = 0
       LEFT JOIN temi t ON t.id = i.tema_id
     UNION ALL
     SELECT 'note', id, title, '' FROM notes`,
  ).map((r) => ({
    kind: String(r.kind) as DocumentTarget['kind'],
    id: String(r.id),
    title: String(r.title ?? ''),
    context: String(r.context ?? ''),
  }))
}

/**
 * Move a loose document to a project, Topic, Item or note. A Documents section
 * that is off there is turned on, so the file stays in sight.
 */
export function linkLooseDocument(
  id: string,
  target: Pick<DocumentTarget, 'kind' | 'id'>,
): void {
  const doc = getLooseDocument(id)
  if (!doc) throw new Error(tr('Document has no content'))
  const file = {
    name: doc.name,
    mime: doc.mime,
    content_b64: doc.content_b64,
    size_bytes: doc.size_bytes,
  }
  if (target.kind === 'project') {
    importProjectDocument({ project_id: target.id, ...file })
    const project = getProject(target.id)!
    if (!getProjectConfig(project).project_documents) {
      updateProjectSectionFlags(target.id, { project_documents: true })
    }
  } else if (target.kind === 'note') {
    importNoteDocument({ note_id: target.id, ...file })
  } else {
    importEntityDocument({ owner_kind: target.kind, owner_id: target.id, ...file })
    if (!documentsOn(target.kind, target.id)) {
      setDocumentsOn(target.kind, target.id, true)
    }
  }
  deleteLooseDocument(id)
}
