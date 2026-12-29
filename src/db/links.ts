/** URLs and local paths of a project, a Topic or an Item. */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { tr } from '../lib/i18n/tr'
import { getDatabase, persistDatabase } from './client'
import { ownerTable } from './documents'
import { getProject } from './projects'
import { allRows, nowIso, oneRow } from './rows'
import type {
  DocumentOwnerKind,
  EntityLink,
  EntityLinkKind,
  EntityLinkOwnerKind,
} from './types'
import { getProjectConfig } from './vaultConfig'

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
