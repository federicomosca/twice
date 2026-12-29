import { tr } from './i18n/tr'
import { getAccount } from '../db/accounts'
import { getLesson } from '../db/books'
import { getItem } from '../db/items'
import { getNote } from '../db/notes'
import { getSal } from '../db/progress'
import { getProject } from '../db/projects'
import { getTema } from '../db/topics'
import type { NavSelection } from '../db/types'
import { getLanguage, t } from './i18n'

/** Stable key for equality / history dedupe. */
export function navKey(sel: NavSelection): string {
  if ('id' in sel) return `${sel.kind}:${sel.id}`
  if (sel.kind === 'new-project') {
    return sel.accountId ? `new-project:${sel.accountId}` : 'new-project'
  }
  return sel.kind
}

/** Short label for Back / chrome (not internal kind ids). Language-aware. */
export function navTitle(sel: NavSelection): string {
  const lang = getLanguage()
  switch (sel.kind) {
    case 'home':
      return t('nav.home', lang)
    case 'updates':
      return t('nav.updates', lang)
    case 'schematic':
      return t('nav.pickup', lang)
    case 'pipeline':
      return t('nav.pipeline', lang)
    case 'calendar':
      return t('nav.calendar', lang)
    case 'timeline':
      return t('nav.time', lang)
    case 'settings':
      return t('nav.settings', lang)
    case 'workspace-settings':
      return t('workspaces.settings', lang)
    case 'properties-editor':
      return t('workspaces.entity.propertiesEditor', lang)
    case 'workspaces':
      return t('nav.workspaces', lang)
    case 'notes':
      return t('nav.notes', lang)
    case 'note':
      return getNote(sel.id)?.title || t('nav.note', lang)
    case 'lessons':
      return t('nav.learn', lang)
    case 'lesson':
      return getLesson(sel.id)?.title || t('nav.learn', lang)
    case 'sals':
      return t('nav.sal', lang)
    case 'sal': {
      const sal = getSal(sel.id)
      return sal ? `${tr('Progress')} ${sal.day}` : t('nav.sal', lang)
    }
    case 'manual':
      return tr('Knowledge')
    case 'documents':
      return t('nav.documents', lang)
    case 'accounts':
      return t('nav.portfolio', lang)
    case 'account':
      return getAccount(sel.id)?.name || t('nav.account', lang)
    case 'projects':
      return t('nav.portfolio', lang)
    case 'archive':
      return t('nav.archive', lang)
    case 'new-project':
      return t('project.new', lang)
    case 'project':
      return getProject(sel.id)?.name || t('nav.project', lang)
    case 'tema':
      return getTema(sel.id)?.title || t('nav.tema', lang)
    case 'item':
      return getItem(sel.id)?.title || t('nav.item', lang)
  }
}
