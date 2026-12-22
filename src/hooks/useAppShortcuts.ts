import { useEffect } from 'react'
import { getItem, getTema } from '../db/queries'
import type { NavSelection, NoteKind } from '../db/types'
import { shortcutFor, shortcutLabel } from '../lib/shortcutPref'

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
  /** Open Calendar (Tema due dates) — Alt+C. */
  onCalendar?: () => void
  /** Open Time dashboard — Alt+T. */
  onTime?: () => void
  /** Open Pickup (ex-Schematic) — Alt+P. Projects: sidebar icon only. */
  onPickup?: () => void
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
  onTime,
  onPickup,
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
        !['newTopic', 'newItem', 'newAccount', 'pickup', 'sal', 'learn', 'notes', 'calendar', 'time'].includes(action)
      ) {
        return
      }

      e.preventDefault()
      e.stopPropagation()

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

      if (action === 'time') {
        onTime?.()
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
          onFlash?.(`Open a project to create a topic (${shortcutLabel('newTopic')}).`)
          return
        }
        onCreate({ type: 'tema', projectId })
        return
      }

      if (action === 'newItem') {
        const projectId = resolveProjectId(selection)
        if (!projectId) {
          onFlash?.(`Open a project or topic to create an Item (${shortcutLabel('newItem')}).`)
          return
        }
        onCreate({
          type: 'item',
          projectId,
          temaId: resolveTemaId(selection),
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
    onTime,
    onPickup,
    onQuickSwitcher,
    onNavBack,
    onNavForward,
  ])
}
