import { tr } from './i18n/tr'
import { getAccount } from '../db/accounts'
import { getBook, getBookPage } from '../db/books'
import { getItem } from '../db/items'
import { getNote } from '../db/notes'
import { getProgressReport } from '../db/progress'
import { getProject } from '../db/projects'
import { getTopic } from '../db/topics'
import type { NavSelection } from '../db/types'

/** Stable key for equality / history dedupe. */
export function navKey(sel: NavSelection): string {
  if ('id' in sel) return `${sel.kind}:${sel.id}`
  if (sel.kind === 'new-project') {
    return sel.accountId ? `new-project:${sel.accountId}` : 'new-project'
  }
  return sel.kind
}

const RECORD = {
  account: getAccount,
  project: getProject,
  knowledge: getProject,
  topic: getTopic,
  item: getItem,
  note: getNote,
  book: getBook,
  'book-page': getBookPage,
  'progress-report': getProgressReport,
}

/** False when the page is about a record that was deleted. */
export function pageExists(page: NavSelection): boolean {
  return !('id' in page) || RECORD[page.kind](page.id) !== null
}

/** Short label for Back / chrome (not internal kind ids). Language-aware. */
export function navTitle(sel: NavSelection): string {
  switch (sel.kind) {
    case 'home':
      return tr('Today')
    case 'updates':
      return tr('Updates')
    case 'pickup':
      return tr('Pickup')
    case 'pipeline':
      return tr('Pipeline')
    case 'calendar':
      return tr('Calendar')
    case 'timeline':
      return tr('Time')
    case 'settings':
      return tr('Settings')
    case 'vault-settings':
      return tr('Vault settings')
    case 'properties-editor':
      return tr('Properties Editor')
    case 'vaults':
      return tr('Vaults')
    case 'notes':
      return tr('Notes')
    case 'note':
      return getNote(sel.id)?.title || tr('Note')
    case 'books':
      return tr('Books')
    case 'manuals':
      return tr('Project Knowledge')
    case 'book':
      return getBook(sel.id)?.title || tr('Book')
    case 'book-page':
      return getBookPage(sel.id)?.title || tr('Books')
    case 'progress':
      return tr('Progress')
    case 'progress-report': {
      const report = getProgressReport(sel.id)
      return report ? `${tr('Progress')} ${report.day}` : tr('Progress')
    }
    case 'knowledge':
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
    case 'topic':
      return getTopic(sel.id)?.title || tr('Topic')
    case 'item':
      return getItem(sel.id)?.title || tr('Item')
  }
}
