/** URLs and local paths of a project, a Topic or an Item. */
import { allRows, deleteRow, insertRow, nextPlace, nowIso, oneRow, updateRow } from './rows'
import { sectionOn, showSection } from './sections'
import type { EntityLink, EntityLinkKind, Owner } from './types'

const OF_OWNER = 'entity_links WHERE owner_kind = :kind AND owner_id = :id AND link_kind = :link_kind'

export function listEntityLinks({ kind, id }: Owner, link_kind: EntityLinkKind): EntityLink[] {
  return allRows(`SELECT * FROM ${OF_OWNER} ORDER BY sort_order, created_at`, { kind, id, link_kind })
}

export function getEntityLink(id: string): EntityLink | null {
  return oneRow(`SELECT * FROM entity_links WHERE id = :id`, { id })
}

export function addEntityLink(owner: Owner, link_kind: EntityLinkKind, value = ''): EntityLink {
  // What is added must also show, even where the section was turned off.
  if (!sectionOn(owner, link_kind)) showSection(owner, link_kind, true)
  const { kind, id } = owner
  const link = insertRow('entity_links', {
    owner_kind: kind,
    owner_id: id,
    link_kind,
    value,
    sort_order: nextPlace(OF_OWNER, { kind, id, link_kind }),
    created_at: nowIso(),
  })
  return getEntityLink(link)!
}

export function updateEntityLink(
  id: string,
  patch: Partial<Pick<EntityLink, 'value' | 'title'>>,
): void {
  updateRow('entity_links', id, patch)
}

export function deleteEntityLink(id: string): void {
  deleteRow('entity_links', id)
}
