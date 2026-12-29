import { tr } from './i18n/tr'
import { getAccount } from '../db/accounts'
import { getLesson } from '../db/books'
import { getItem } from '../db/items'
import { getNote } from '../db/notes'
import { getSal } from '../db/progress'
import { getProject } from '../db/projects'
import { getTema } from '../db/topics'
import type { NavSelection } from '../db/types'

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
  switch (sel.kind) {
    case 'home':
      return tr('Home')
    case 'updates':
      return tr('Updates')
    case 'schematic':
      return tr('Pickup')
    case 'pipeline':
      return tr('Pipeline')
    case 'calendar':
      return tr('Calendar')
    case 'timeline':
      return tr('Time')
    case 'settings':
      return tr('Settings')
    case 'workspace-settings':
      return tr('Vault settings')
    case 'properties-editor':
      return tr('Properties Editor')
    case 'workspaces':
      return tr('Vaults')
    case 'notes':
      return tr('Notes')
    case 'note':
      return getNote(sel.id)?.title || tr('Note')
    case 'lessons':
      return tr('Books')
    case 'lesson':
      return getLesson(sel.id)?.title || tr('Books')
    case 'sals':
      return tr('Progress')
    case 'sal': {
      const sal = getSal(sel.id)
      return sal ? `${tr('Progress')} ${sal.day}` : tr('Progress')
    }
    case 'manual':
      return tr('Knowledge')
    case 'documents':
      return tr('Documents')
    case 'accounts':
      return tr('Portfolio')
    case 'account':
      return getAccount(sel.id)?.name || tr('Account')
    case 'projects':
      return tr('Portfolio')
    case 'archive':
      return tr('Archive')
    case 'new-project':
      return tr('New project')
    case 'project':
      return getProject(sel.id)?.name || tr('Project')
    case 'tema':
      return getTema(sel.id)?.title || tr('Topic')
    case 'item':
      return getItem(sel.id)?.title || tr('Item')
  }
}
