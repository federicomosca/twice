/**
 * The URLs, local paths and documents of a whole project: its own, and those of
 * its Topics and Items. Each one stays where it was added.
 */
import type { BindParams } from 'sql.js'
import { tr } from '../lib/i18n/tr'
import { getDatabase } from './client'

export type ResourceKind = 'url' | 'path' | 'doc'

export type ProjectResource = {
  id: string
  kind: ResourceKind
  owner: 'project' | 'tema' | 'item'
  owner_id: string
  /** Title of the Topic or Item it is on; empty on the project. */
  owner_title: string
  title: string
  /** The address, the path, or the name of the document. */
  value: string
  /** When it was added. */
  at: string
}

function rows(sql: string, params: BindParams): Record<string, unknown>[] {
  const stmt = getDatabase().prepare(sql)
  try {
    stmt.bind(params)
    const out: Record<string, unknown>[] = []
    while (stmt.step()) out.push(stmt.getAsObject())
    return out
  } finally {
    stmt.free()
  }
}

/** The owners of one project, to join anything owned against them. */
const OWNERS = `
  WITH owners(kind, id, title, level) AS (
    SELECT 'project', id, '', 0 FROM projects WHERE id = :pid
    UNION ALL SELECT 'tema', id, title, 1 FROM temi WHERE project_id = :pid
    UNION ALL SELECT 'item', id, title, 2 FROM items WHERE project_id = :pid
  )`

/** Project first, then Topics, then Items; in each, the oldest first. */
export function listProjectResources(projectId: string): ProjectResource[] {
  return rows(
    `${OWNERS}
     SELECT l.id, l.link_kind AS kind, o.kind AS owner, o.id AS owner_id,
            o.title AS owner_title, l.title, l.value, o.level, l.created_at AS at
       FROM entity_links l JOIN owners o ON o.kind = l.owner_kind AND o.id = l.owner_id
     UNION ALL
     SELECT d.id, 'doc', 'project', d.project_id, '', '', d.name, 0, d.created_at
       FROM project_documents d WHERE d.project_id = :pid
     UNION ALL
     SELECT d.id, 'doc', o.kind, o.id, o.title, '', d.name, o.level, d.created_at
       FROM entity_documents d JOIN owners o ON o.kind = d.owner_kind AND o.id = d.owner_id
     ORDER BY 8, 9`,
    { ':pid': projectId },
  ).map((r) => ({
    id: String(r.id),
    kind: String(r.kind) as ResourceKind,
    owner: String(r.owner) as ProjectResource['owner'],
    owner_id: String(r.owner_id),
    owner_title: String(r.owner_title ?? ''),
    title: String(r.title ?? ''),
    value: String(r.value ?? ''),
    at: String(r.at),
  }))
}

/** Two spellings of the same address or folder compare equal. */
export function sameAddress(kind: 'url' | 'path', value: string): string {
  const v = value.trim()
  if (kind === 'path') return v.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
  const full = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`
  return full
    .replace(/^[a-z]+:\/\/[^/?#]+/i, (start) => start.toLowerCase())
    .replace(/\/+$/, '')
}

export const resourceOwnerLabel = (r: Pick<ProjectResource, 'owner' | 'owner_title'>) =>
  r.owner === 'project' ? tr('Project') : r.owner_title

function projectOf(kind: string, ownerId: string): string | null {
  if (kind === 'project') return ownerId
  const table = kind === 'tema' ? 'temi' : 'items'
  const row = rows(`SELECT project_id FROM ${table} WHERE id = :id`, { ':id': ownerId })[0]
  return row ? String(row.project_id) : null
}

/** Where else in its project the address of this link already is, if anywhere. */
export function duplicateOfLink(linkId: string): ProjectResource | null {
  const link = rows(`SELECT * FROM entity_links WHERE id = :id`, { ':id': linkId })[0]
  if (!link || !String(link.value).trim()) return null
  const projectId = projectOf(String(link.owner_kind), String(link.owner_id))
  if (!projectId) return null
  const kind = String(link.link_kind) as 'url' | 'path'
  const wanted = sameAddress(kind, String(link.value))
  const all = listProjectResources(projectId).filter(
    (r) => r.kind === kind && r.value.trim() && sameAddress(kind, r.value) === wanted,
  )
  // Only the later ones are copies: the one added first stays unmarked.
  const [first] = [...all].sort((a, b) => a.at.localeCompare(b.at))
  return first && first.id !== linkId ? first : null
}

/** Where in this project a document with exactly these bytes already is. */
export function findSameDocument(
  owner: 'project' | 'tema' | 'item',
  ownerId: string,
  contentB64: string,
): ProjectResource | null {
  const projectId = projectOf(owner, ownerId)
  if (!projectId) return null
  const ids = new Set(
    rows(
      `SELECT id FROM project_documents WHERE content_b64 = :c
       UNION ALL SELECT id FROM entity_documents WHERE content_b64 = :c`,
      { ':c': contentB64 },
    ).map((r) => String(r.id)),
  )
  if (ids.size === 0) return null
  return listProjectResources(projectId).find((r) => r.kind === 'doc' && ids.has(r.id)) ?? null
}
