import { useEffect, useRef } from 'react'
import { getItem } from '../db/items'
import { getTopic } from '../db/topics'
import type { NavSelection } from '../db/types'
import { projectsViewPref } from '../lib/appPrefs'
import { tr } from '../lib/i18n/tr'
import { type ShortcutId, shortcutFor, shortcutLabel } from '../lib/shortcutPref'
import { timerTarget } from '../lib/timer'
import type { AppContextValue } from './AppContext'

/** The project a page belongs to, and its Topic if it has one. */
function placeOf(page: NavSelection): { projectId?: string; topicId?: string | null } {
  switch (page.kind) {
    case 'project':
      return { projectId: page.id }
    case 'topic':
      return { projectId: getTopic(page.id)?.project_id, topicId: page.id }
    case 'item': {
      const item = getItem(page.id)
      return { projectId: item?.project_id, topicId: item?.topic_id }
    }
    default:
      return {}
  }
}

function renamePage(): boolean {
  const title = document.querySelector<HTMLTextAreaElement>('.main .title-input')
  title?.focus()
  title?.select()
  return title !== null
}

/**
 * The shortcuts of the app; the editor handles its own. The keys are in
 * `shortcutPref.ts` and can be changed in Settings.
 */
export function useShortcuts(
  app: AppContextValue,
  { forward, toggleSwitcher }: { forward: () => void; toggleSwitcher: () => void },
): void {
  const { page, open, create, flash } = app

  const actions: Partial<Record<ShortcutId, () => void>> = {
    quickSwitcher: toggleSwitcher,
    back: () => app.back(),
    forward,

    home: () => open({ kind: 'home' }),
    documents: () => open({ kind: 'documents' }),
    portfolio: () => open({ kind: projectsViewPref.load() }),
    pickup: () => open({ kind: 'pickup' }),
    pipeline: () => open({ kind: 'pipeline' }),
    learn: () => open({ kind: 'books' }),
    calendar: () => open({ kind: 'calendar' }),
    time: () => open({ kind: 'timeline' }),
    progress: app.openTodayProgress,
    notes: app.openNotes,
    knowledge: () => {
      // Already there: keep the area being read.
      if (page.kind === 'knowledge') return
      const { projectId } = placeOf(page)
      if (projectId) open({ kind: 'knowledge', id: projectId })
      else flash(tr('Open a project to see its Knowledge ({0}).', shortcutLabel('knowledge')))
    },
    goToTimer: () => {
      const target = timerTarget()
      if (target === 'free-without-item') flash(tr('The timer has no Item yet'))
      else if (target) open(target)
      else flash(tr('No timer to go to'))
    },

    newAccount: () => create({ type: 'account' }),
    newTopic: () => {
      const { projectId } = placeOf(page)
      if (projectId) create({ type: 'topic', projectId })
      else flash(tr('Open a project to create a topic ({0}).', shortcutLabel('newTopic')))
    },
    newItem: () => {
      const { projectId, topicId } = placeOf(page)
      if (!projectId) {
        flash(tr('Open a project or topic to create an Item ({0}).', shortcutLabel('newItem')))
        return
      }
      create({
        type: 'item',
        projectId,
        topicId,
        // From an Item's page the new one is offered as related to it.
        relateToItemId: page.kind === 'item' ? page.id : undefined,
      })
    },
    rename: () => {
      if (!renamePage()) flash(tr('There is nothing to rename here.'))
    },
  }

  const latest = useRef(actions)
  latest.current = actions
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const id = shortcutFor(e)
      const action = id && latest.current[id]
      if (!action) return
      // A dialog keeps the keys to itself; the switcher also closes with its own.
      const dialog = document.querySelector('[aria-modal="true"]')
      if (dialog && !(id === 'quickSwitcher' && dialog.matches('.quick-switcher'))) return
      e.preventDefault()
      e.stopPropagation()
      action()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
