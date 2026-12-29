/**
 * The URLs, local paths and documents of a whole project: its own, and those of
 * its Topics and Items. Each one stays where it was added.
 */
import { tr } from '../lib/i18n/tr'
import { compareDates } from '../lib/sort'
import { getEntityLink } from './links'
import { allRows, oneRow, TABLE_OF } from './rows'
import type { EntityLinkKind, Owner } from './types'

export type ResourceKind = EntityLinkKind | 'doc'

export type ProjectResource = {
  id: string
  kind: ResourceKind
  owner: Owner['kind']
  owner_id: string
  /** Title of the Topic or Item it is on; empty on the project. */
  owner_title: string
  title: string
  /** The address, the path, or the name of the document. */
  value: string
  /** When it was added. */
  at: string
}

/** The owners of one project, to join anything owned against them. */
const OWNERS = `
  WITH owners(kind, id, title, level) AS (
    SELECT 'project', id, '', 0 FROM projects WHERE id = :projectId
    UNION ALL SELECT 'topic', id, title, 1 FROM topics WHERE project_id = :projectId
    UNION ALL SELECT 'item', id, title, 2 FROM items WHERE project_id = :projectId
  )`

/** Project first, then Topics, then Items; in each, the oldest first. */
export function listProjectResources(projectId: string): ProjectResource[] {
  return allRows(
    `${OWNERS}
     SELECT l.id, l.link_kind AS kind, o.kind AS owner, o.id AS owner_id,
            o.title AS owner_title, l.title, l.value, o.level, l.created_at AS at
       FROM entity_links l JOIN owners o ON o.kind = l.owner_kind AND o.id = l.owner_id
     UNION ALL
     SELECT d.id, 'doc', 'project', d.project_id, '', '', d.name, 0, d.created_at
       FROM project_documents d WHERE d.project_id = :projectId
     UNION ALL
     SELECT d.id, 'doc', o.kind, o.id, o.title, '', d.name, o.level, d.created_at
       FROM entity_documents d JOIN owners o ON o.kind = d.owner_kind AND o.id = d.owner_id
     ORDER BY level, at`,
    { projectId },
  )
}

/** Two spellings of the same address or folder compare equal. */
function sameAddress(kind: EntityLinkKind, value: string): string {
  const v = value.trim()
  if (kind === 'path') return v.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
  const full = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`
  return full
    .replace(/^[a-z]+:\/\/[^/?#]+/i, (start) => start.toLowerCase())
    .replace(/\/+$/, '')
}

export const resourceOwnerLabel = (r: Pick<ProjectResource, 'owner' | 'owner_title'>) =>
  r.owner === 'project' ? tr('Project') : r.owner_title

/** Everything in the project this is in; nothing when it is gone. */
function resourcesAround({ kind, id }: Owner): ProjectResource[] {
  if (kind === 'project') return listProjectResources(id)
  const owner = oneRow<{ project_id: string }>(
    `SELECT project_id FROM ${TABLE_OF[kind]} WHERE id = :id`,
    { id },
  )
  return owner ? listProjectResources(owner.project_id) : []
}

/** Where else in its project the address of this link already is, if anywhere. */
export function duplicateOfLink(linkId: string): ProjectResource | null {
  const link = getEntityLink(linkId)
  if (!link?.value.trim()) return null
  const { owner_kind, owner_id, link_kind } = link
  const wanted = sameAddress(link_kind, link.value)
  // Only the later ones are copies: the one added first stays unmarked.
  const [first] = resourcesAround({ kind: owner_kind, id: owner_id })
    .filter((r) => r.kind === link_kind && r.value.trim() && sameAddress(link_kind, r.value) === wanted)
    .sort((a, b) => compareDates(a.at, b.at))
  return first && first.id !== linkId ? first : null
}

/** Where in the project of `owner` a document with the same content already is. */
export function findSameDocument(owner: Owner, sha256: string): ProjectResource | null {
  const same = new Set(
    allRows<{ id: string }>(
      `WITH same AS (SELECT id FROM files WHERE sha256 = :sha256)
       SELECT id FROM project_documents WHERE file_id IN same
       UNION ALL SELECT id FROM entity_documents WHERE file_id IN same`,
      { sha256 },
    ).map((row) => row.id),
  )
  if (same.size === 0) return null
  return resourcesAround(owner).find((r) => r.kind === 'doc' && same.has(r.id)) ?? null
}
