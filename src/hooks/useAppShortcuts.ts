import { useEffect } from 'react'
import { getItem, getTema } from '../db/queries'
import type { NavSelection, NoteKind } from '../db/types'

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
 * Shortcuts aligned with Federico’s Obsidian vault:
 * Alt+K tema, Alt+I item, Alt+P Pickup, Alt+A account,
 * Alt+S today’s SAL, Alt+L Learn, Alt+N Notes (Daily Note),
 * Alt+C Calendar (Tema due dates), Alt+T Time,
 * Alt+E quick switcher (avoids Ctrl/Cmd+O/P browser & OS bindings;
 *   Alt+O is reserved for ordered lists in the note editor;
 *   Alt+1/2/3 headings are handled in the note editor),
 * Alt+Left / Alt+Right nav stack back / forward.
 * New project: sidebar “+ Project” → dedicated page (no Alt shortcut).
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
      if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return

      const key = e.key.toLowerCase()

      // Alt+E: parent toggles the switcher (and no-ops if another modal is open).
      if (key === 'e') {
        e.preventDefault()
        e.stopPropagation()
        onQuickSwitcher?.()
        return
      }

      // Alt+Left / Alt+Right: navigate the app nav stack (not browser history alone).
      if (key === 'arrowleft') {
        if (dialogOpen) return
        e.preventDefault()
        e.stopPropagation()
        onNavBack?.()
        return
      }
      if (key === 'arrowright') {
        if (dialogOpen) return
        e.preventDefault()
        e.stopPropagation()
        onNavForward?.()
        return
      }

      if (dialogOpen) return
      if (!['k', 'i', 'p', 'a', 's', 'l', 'n', 'c', 't'].includes(key)) return

      e.preventDefault()
      e.stopPropagation()

      if (key === 's') {
        onSal?.()
        return
      }

      if (key === 'l') {
        onLessons?.()
        return
      }

      if (key === 'n') {
        onQuickNote?.()
        return
      }

      if (key === 'c') {
        onCalendar?.()
        return
      }

      if (key === 't') {
        onTime?.()
        return
      }

      if (key === 'p') {
        onPickup?.()
        return
      }

      if (key === 'a') {
        onCreate({ type: 'account' })
        return
      }

      if (key === 'k') {
        const projectId = resolveProjectId(selection)
        if (!projectId) {
          onFlash?.('Open a project to create a tema (Alt+K).')
          return
        }
        onCreate({ type: 'tema', projectId })
        return
      }

      if (key === 'i') {
        const projectId = resolveProjectId(selection)
        if (!projectId) {
          onFlash?.('Open a project or tema to create an item (Alt+I).')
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
