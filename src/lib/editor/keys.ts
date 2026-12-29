import type { Editor } from '@tiptap/core'
import { type ShortcutId, shortcutFor } from '../shortcutPref'
import { clearFormatting, cycleCheckbox, deleteLine, moveBlock } from './editingExtensions'

function toggleHeading(editor: Editor, level: 1 | 2 | 3): void {
  if (editor.isActive('heading', { level })) editor.commands.setParagraph()
  else editor.chain().clearNodes().setHeading({ level }).run()
}

function move(editor: Editor, direction: 'up' | 'down'): void {
  const moved = moveBlock(editor.state, direction)
  if (moved) editor.view.dispatch(moved)
}

const ACTIONS: Partial<Record<ShortcutId, (editor: Editor) => void>> = {
  heading1: (editor) => toggleHeading(editor, 1),
  heading2: (editor) => toggleHeading(editor, 2),
  heading3: (editor) => toggleHeading(editor, 3),
  deleteLine: (editor) => editor.view.dispatch(deleteLine(editor.state)),
  clearFormat: clearFormatting,
  bulletList: (editor) => editor.commands.toggleBulletList(),
  numberedList: (editor) => editor.commands.toggleOrderedList(),
  checkbox: cycleCheckbox,
  moveUp: (editor) => move(editor, 'up'),
  moveDown: (editor) => move(editor, 'down'),
}

/**
 * The keys of a note besides those of Tiptap: the shortcuts of the user, and
 * Tab in lists. True when the key was used.
 */
export function handleNoteKey(editor: Editor, e: KeyboardEvent): boolean {
  const action = shortcutFor(e)
  const run = action && ACTIONS[action]
  if (run) {
    run(editor)
    return true
  }
  if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return false
  // Code blocks and tables have their own Tab.
  if (editor.isActive('codeBlock') || editor.isActive('table')) return false
  const item = editor.isActive('taskItem') ? 'taskItem' : 'listItem'
  if (e.shiftKey) editor.commands.liftListItem(item)
  else editor.commands.sinkListItem(item)
  // Never let Tab leave the note half way through a list.
  return true
}
