import { useEffect } from 'react'
import { getItem } from '../db/items'
import { getTema } from '../db/topics'
import type { NavSelection, NoteKind } from '../db/types'
import { shortcutFor, shortcutLabel } from '../lib/shortcutPref'
import { tr } from '../lib/i18n/tr'

export type ShortcutCreate =
  | { type: 'account' }
  | { type: 'project'; accountId?: string }
  | {
      type: 'tema'
      projectId: string
      startDate?: string | null
      dueAt?: string | null
      pickProject?: boolean
    }
  | {
      type: 'item'
      projectId: string
      temaId: string | null
      startDate?: string | null
      dueAt?: string | null
      pickParent?: boolean
      /** After create, relate the new item to this one and open it. */
      relateToItemId?: string
    }
  | { type: 'note'; noteKind: NoteKind }

type Options = {
  enabled: boolean
  selection: NavSelection
  dialogOpen: boolean
  onCreate: (action: ShortcutCreate) => void
  onFlash?: (message: string) => void
  onSal?: () => void
  onLessons?: () => void
  onQuickNote?: () => void
  /** Open Calendar (Tema due dates) — Alt+D. */
  onCalendar?: () => void
  /** Open Home — Alt+W. */
  onHome?: () => void
  /** Open Documents — Alt+A. */
  onDocuments?: () => void
  /** Open Portfolio (Projects / Accounts) — Alt+F. */
  onPortfolio?: () => void
  /** Open the Knowledge of a project — Alt+K. */
  onKnowledge?: (projectId: string) => void
  /** Open Time dashboard — Alt+H. */
  onTime?: () => void
  /** Open what the timer is tracking — Alt+B. */
  onGoToTimer?: () => void
  /** Open Pickup (ex-Schematic) — Alt+U. Projects: sidebar icon only. */
  onPickup?: () => void
  /** Open Pipeline — Alt+P. */
  onPipeline?: () => void
  /** Open Obsidian-like quick switcher (Alt+E). */
  onQuickSwitcher?: () => void
  /** Nav stack back (Alt+Left). */
  onNavBack?: () => void
  /** Nav stack forward (Alt+Right). */
  onNavForward?: () => void
}

function resolveProjectId(selection: NavSelection): string | null {
  if (selection.kind === 'project') return selection.id
  if (selection.kind === 'tema') return getTema(selection.id)?.project_id ?? null
  if (selection.kind === 'item') return getItem(selection.id)?.project_id ?? null
  return null
}

function resolveTemaId(selection: NavSelection): string | null {
  if (selection.kind === 'tema') return selection.id
  if (selection.kind === 'item') return getItem(selection.id)?.tema_id ?? null
  return null
}

/**
 * App-wide shortcuts. Keys come from lib/shortcutPref (defaults follow an
 * Obsidian vault; the user can change them in Settings → Shortcuts).
 */
export function useAppShortcuts({
  enabled,
  selection,
  dialogOpen,
  onCreate,
  onFlash,
  onSal,
  onLessons,
  onQuickNote,
  onCalendar,
  onHome,
  onDocuments,
  onPortfolio,
  onKnowledge,
  onTime,
  onGoToTimer,
  onPickup,
  onPipeline,
  onQuickSwitcher,
  onNavBack,
  onNavForward,
}: Options): void {
  useEffect(() => {
    if (!enabled) return

    const onKeyDown = (e: KeyboardEvent) => {
      const action = shortcutFor(e)
      if (!action) return

      // Quick switcher: parent toggles the switcher (and no-ops if another modal is open).
      if (action === 'quickSwitcher') {
        e.preventDefault()
        e.stopPropagation()
        onQuickSwitcher?.()
        return
      }

      // Back / forward: navigate the app nav stack (not browser history alone).
      if (action === 'back') {
        if (dialogOpen) return
        e.preventDefault()
        e.stopPropagation()
        onNavBack?.()
        return
      }
      if (action === 'forward') {
        if (dialogOpen) return
        e.preventDefault()
        e.stopPropagation()
        onNavForward?.()
        return
      }

      if (dialogOpen) return
      // The editor's own shortcuts are handled by the editor.
      if (
        !['newTopic', 'newItem', 'newAccount', 'pickup', 'sal', 'learn', 'notes', 'calendar', 'time', 'goToTimer', 'rename', 'pipeline', 'home', 'documents', 'portfolio', 'knowledge'].includes(action)
      ) {
        return
      }

      e.preventDefault()
      e.stopPropagation()

      if (action === 'rename') {
        const title =
          document.querySelector<HTMLTextAreaElement>('.main .title-input')
        if (!title) {
          onFlash?.(tr('There is nothing to rename here.'))
          return
        }
        title.focus()
        title.select()
        return
      }

      if (action === 'sal') {
        onSal?.()
        return
      }

      if (action === 'learn') {
        onLessons?.()
        return
      }

      if (action === 'notes') {
        onQuickNote?.()
        return
      }

      if (action === 'calendar') {
        onCalendar?.()
        return
      }

      if (action === 'home') {
        onHome?.()
        return
      }

      if (action === 'documents') {
        onDocuments?.()
        return
      }

      if (action === 'portfolio') {
        onPortfolio?.()
        return
      }

      if (action === 'knowledge') {
        // Already there: keep the area being read.
        if (selection.kind === 'manual') return
        const projectId = resolveProjectId(selection)
        if (!projectId) {
          onFlash?.(tr('Open a project to see its Knowledge ({0}).', shortcutLabel('knowledge')))
          return
        }
        onKnowledge?.(projectId)
        return
      }

      if (action === 'time') {
        onTime?.()
        return
      }

      if (action === 'goToTimer') {
        onGoToTimer?.()
        return
      }

      if (action === 'pipeline') {
        onPipeline?.()
        return
      }

      if (action === 'pickup') {
        onPickup?.()
        return
      }

      if (action === 'newAccount') {
        onCreate({ type: 'account' })
        return
      }

      if (action === 'newTopic') {
        const projectId = resolveProjectId(selection)
        if (!projectId) {
          onFlash?.(tr('Open a project to create a topic ({0}).', shortcutLabel('newTopic')))
          return
        }
        onCreate({ type: 'tema', projectId })
        return
      }

      if (action === 'newItem') {
        const projectId = resolveProjectId(selection)
        if (!projectId) {
          onFlash?.(tr('Open a project or topic to create an Item ({0}).', shortcutLabel('newItem')))
          return
        }
        onCreate({
          type: 'item',
          projectId,
          temaId: resolveTemaId(selection),
          // From an Item's page the new one is offered as related to it.
          ...(selection.kind === 'item'
            ? { relateToItemId: selection.id }
            : {}),
        })
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    enabled,
    selection,
    dialogOpen,
    onCreate,
    onFlash,
    onSal,
    onLessons,
    onQuickNote,
    onCalendar,
    onHome,
    onDocuments,
    onPortfolio,
    onKnowledge,
    onTime,
    onGoToTimer,
    onPickup,
    onPipeline,
    onQuickSwitcher,
    onNavBack,
    onNavForward,
  ])
}
