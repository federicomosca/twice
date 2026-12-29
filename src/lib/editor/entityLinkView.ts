/** How an internal link looks, and where its name comes from. */
import type { NodeViewRenderer } from '@tiptap/core'
import { getAccount } from '../../db/accounts'
import { getLesson } from '../../db/books'
import { getItem } from '../../db/items'
import { getNote } from '../../db/notes'
import { getSal } from '../../db/progress'
import { getProject } from '../../db/projects'
import { getTema } from '../../db/topics'
import { tr } from '../i18n/tr'
import { entityLabel, entityNames, type EntityKind } from './entityLink'

const NAMES: Record<EntityKind, (id: string) => string | undefined> = {
  account: (id) => getAccount(id)?.name,
  project: (id) => getProject(id)?.name,
  tema: (id) => getTema(id)?.title,
  item: (id) => getItem(id)?.title,
  note: (id) => getNote(id)?.title,
  lesson: (id) => getLesson(id)?.title,
  sal: (id) => getSal(id)?.day,
}

const KIND_LABEL: Record<EntityKind, string> = {
  account: 'Account',
  project: 'Project',
  tema: 'Topic',
  item: 'Item',
  note: 'Notes',
  lesson: 'Books',
  sal: 'Progress',
}

entityNames.lookup = (kind, id) => {
  const name = NAMES[kind]?.(id)
  if (name == null) return null
  return name.trim() || tr(KIND_LABEL[kind])
}

/** Fired on a link when the vault has changed under it. */
export const ENTITY_REFRESH = 'twice:entity-refresh'

export const entityLinkView: NodeViewRenderer = ({ node }) => {
  let current = node
  const dom = document.createElement('span')
  dom.className = 'entity-link'
  dom.contentEditable = 'false'

  const paint = () => {
    const kind = current.attrs.kind as EntityKind
    const found = entityNames.lookup(kind, current.attrs.id) != null
    dom.dataset.entity = kind
    dom.textContent = entityLabel(current.attrs)
    dom.classList.toggle('is-broken', !found)
    dom.title = found
      ? tr(KIND_LABEL[kind])
      : tr('This element no longer exists')
  }
  paint()
  dom.addEventListener(ENTITY_REFRESH, paint)

  return {
    dom,
    update(next) {
      if (next.type !== current.type) return false
      current = next
      paint()
      return true
    },
    ignoreMutation: () => true,
  }
}
