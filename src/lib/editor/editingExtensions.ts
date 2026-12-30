/** How typing behaves in the note editor, on top of what a note can contain. */
import { Extension, InputRule, type Editor } from '@tiptap/core'
import type { Node as PmNode } from '@tiptap/pm/model'
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'

const WRAP_PAIRS: Record<string, string> = {
  '(': ')',
  '[': ']',
  '{': '}',
  '"': '"',
  "'": "'",
}

/**
 * Typing a bracket or quote over a selection surrounds it; a backtick turns it
 * into code. Returns null when the key should just type.
 */
export function wrapSelection(
  state: EditorState,
  text: string,
): Transaction | null {
  const { selection, schema } = state
  if (!(selection instanceof TextSelection) || selection.empty) return null
  const { from, to, $from, $to } = selection
  if (!$from.parent.isTextblock || !$to.parent.isTextblock) return null

  if (text === '`' && !$from.parent.type.spec.code) {
    return state.tr.addMark(from, to, schema.marks.code.create())
  }
  const close = WRAP_PAIRS[text]
  if (!close) return null
  const tr = state.tr.insertText(close, to).insertText(text, from)
  // Keep the same words selected, so pairs can be stacked: [[ ]].
  return tr.setSelection(TextSelection.create(tr.doc, from + 1, to + 1))
}

/** Depth of the list item holding the caret, or 0 outside lists. */
function itemDepth(tr: Transaction): number {
  const { $from } = tr.selection
  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name
    if (name === 'listItem' || name === 'taskItem') return d
  }
  return 0
}

/**
 * Turn the current list item into another kind; its neighbours stay as they
 * are, in a list split around it.
 */
function changeItem(
  tr: Transaction,
  from: 'listItem' | 'taskItem',
  listName: 'bulletList' | 'taskList',
): boolean {
  const d = itemDepth(tr)
  if (!d) return false
  const { $from } = tr.selection
  const item = $from.node(d)
  if (item.type.name !== from) return false

  const { nodes } = tr.doc.type.schema
  const to = from === 'listItem' ? nodes.taskItem : nodes.listItem
  const list = $from.node(d - 1)
  const listPos = $from.before(d - 1)
  const index = $from.index(d - 1)
  const offset = $from.pos - $from.start(d)

  const siblings: PmNode[] = []
  list.forEach((child) => siblings.push(child))
  const before = siblings.slice(0, index)
  const after = siblings.slice(index + 1)

  const parts: PmNode[] = []
  if (before.length) parts.push(list.type.create(list.attrs, before))
  const beforeSize = parts[0]?.nodeSize ?? 0
  parts.push(nodes[listName].create(null, to.create(null, item.content)))
  if (after.length) {
    const attrs =
      list.type.name === 'orderedList'
        ? { ...list.attrs, start: (list.attrs.start ?? 1) + index + 1 }
        : list.attrs
    parts.push(list.type.create(attrs, after))
  }

  tr.replaceWith(listPos, listPos + list.nodeSize, parts)
  // +1 into the new list, +1 into its item.
  tr.setSelection(
    TextSelection.create(tr.doc, listPos + beforeSize + 2 + offset),
  )
  return true
}

/** Give a checkbox to the current item. False when not in a plain item. */
export function itemToTask(tr: Transaction): boolean {
  return changeItem(tr, 'listItem', 'taskList')
}

/** The checkbox key: add one, then tick it, then take it away. */
export function cycleCheckbox(editor: Editor): void {
  const tr = editor.state.tr
  if (itemToTask(tr)) {
    editor.view.dispatch(tr)
    return
  }
  const d = itemDepth(tr)
  const { $from } = tr.selection
  if (!d || $from.node(d).type.name !== 'taskItem') {
    editor.commands.toggleTaskList()
    return
  }
  const item = $from.node(d)
  if (!item.attrs.checked) {
    tr.setNodeMarkup($from.before(d), undefined, {
      ...item.attrs,
      checked: true,
    })
    editor.view.dispatch(tr)
    return
  }
  // A nested item keeps its level as a bullet; otherwise a plain line.
  const nested = d > 2 && /Item$/.test($from.node(d - 2).type.name)
  if (nested) {
    if (changeItem(tr, 'taskItem', 'bulletList')) editor.view.dispatch(tr)
  } else editor.commands.liftListItem('taskItem')
}

/** Swap the current list item or block with the one above or below. */
export function moveBlock(
  state: EditorState,
  direction: 'up' | 'down',
): Transaction | null {
  const tr = state.tr
  const { $from } = tr.selection
  const d = itemDepth(tr) || 1
  if ($from.depth < d) return null
  const parent = $from.node(d - 1)
  const index = $from.index(d - 1)
  const target = direction === 'up' ? index - 1 : index + 1
  if (target < 0 || target >= parent.childCount) return null

  const node = parent.child(index)
  const other = parent.child(target)
  const start = $from.before(d)
  let caret: number
  if (direction === 'up') {
    tr.replaceWith(start - other.nodeSize, start + node.nodeSize, [node, other])
    caret = $from.pos - other.nodeSize
  } else {
    tr.replaceWith(start, start + node.nodeSize + other.nodeSize, [other, node])
    caret = $from.pos + other.nodeSize
  }
  return tr.setSelection(TextSelection.create(tr.doc, caret)).scrollIntoView()
}

/** The line breaks inside a block, as offsets; each is one position wide. */
function lineBreaks(block: PmNode): number[] {
  const breaks: number[] = []
  block.forEach((child, offset) => {
    if (child.type.name === 'hardBreak') breaks.push(offset)
    else if (child.isText) {
      for (const found of child.text!.matchAll(/\n/g)) {
        breaks.push(offset + found.index)
      }
    }
  })
  return breaks
}

/**
 * Delete the line holding the caret: one line of a code block or wrapped
 * paragraph, else the list item or block. Items nested under it move up.
 */
export function deleteLine(state: EditorState): Transaction {
  const tr = state.tr
  const { $from } = tr.selection
  const block = $from.parent
  const done = (at: number) =>
    tr.setSelection(TextSelection.near(tr.doc.resolve(at), 1)).scrollIntoView()

  const breaks = lineBreaks(block)
  if (breaks.length) {
    const start = $from.start()
    const before = breaks.filter((b) => b < $from.parentOffset).pop()
    const after = breaks.find((b) => b >= $from.parentOffset)
    const from = start + (before == null ? 0 : after == null ? before : before + 1)
    const to = start + (after == null ? block.content.size : before == null ? after + 1 : after + 1)
    tr.delete(from, to)
    return done(from)
  }

  let d = itemDepth(tr) || $from.depth
  const node = $from.node(d)
  // Only when the caret is on the item's own first line.
  if (node.childCount > 1 && d < $from.depth && $from.index(d) === 0) {
    const nested = node.child(1)
    if (node.childCount === 2 && nested.type === $from.node(d - 1).type) {
      tr.replaceWith($from.before(d), $from.after(d), nested.content)
      return done($from.before(d))
    }
    tr.delete($from.start(), $from.end())
    return done($from.start())
  }
  if (d < $from.depth && $from.index(d) > 0) d = $from.depth

  // Take the wrappers that would be left empty with it, but never a table cell.
  while (d > 1 && $from.node(d - 1).childCount === 1) {
    if (/^table(Cell|Header)$/.test($from.node(d - 1).type.name)) {
      tr.delete($from.start(), $from.end())
      return done($from.start())
    }
    d--
  }
  const from = $from.before(d)
  if (d === 1 && tr.doc.childCount === 1) {
    tr.replaceWith(0, tr.doc.content.size, state.schema.nodes.paragraph.create())
  } else tr.delete(from, $from.after(d))
  return done(Math.min(from, tr.doc.content.size))
}

/**
 * With nothing selected, copy and cut take the line holding the caret: the same
 * as selecting it first. Cut then deletes it as `deleteLine` does.
 */
function takeLine(view: EditorView, event: ClipboardEvent): boolean {
  const { selection, doc } = view.state
  const cut = event.type === 'cut'
  if (!(selection instanceof TextSelection) || !selection.empty) return false
  if (!event.clipboardData || (cut && !view.editable)) return false
  const { $from } = selection
  const breaks = lineBreaks($from.parent)
  const before = breaks.filter((b) => b < $from.parentOffset).pop()
  const after = breaks.find((b) => b >= $from.parentOffset)
  const from = $from.start() + (before == null ? 0 : before + 1)
  const to = after == null ? $from.end() : $from.start() + after

  // An empty line leaves the clipboard as it is: to prevent the event would write there.
  if (from < to) {
    event.preventDefault()
    const { dom, text } = view.serializeForClipboard(TextSelection.create(doc, from, to).content())
    event.clipboardData.clearData()
    event.clipboardData.setData('text/html', dom.innerHTML)
    event.clipboardData.setData('text/plain', text)
  }
  if (cut) view.dispatch(deleteLine(view.state).setMeta('uiEvent', 'cut'))
  return true
}

export const LineClipboard = Extension.create({
  name: 'lineClipboard',
  addProseMirrorPlugins() {
    return [new Plugin({ props: { handleDOMEvents: { copy: takeLine, cut: takeLine } } })]
  },
})

/** Plain text again: the selection, or the whole block holding the caret. */
export function clearFormatting(editor: Editor): void {
  const { $from, empty } = editor.state.selection
  const chain = editor.chain()
  if (empty) chain.setTextSelection({ from: $from.start(), to: $from.end() })
  chain.unsetAllMarks().clearNodes()
  if (empty) {
    // The block has moved: leave the caret at the end of where it is now.
    chain.command(({ tr }) => {
      tr.setSelection(TextSelection.near(tr.doc.resolve(tr.selection.to), -1))
      return true
    })
  }
  chain.run()
}

/** `[ ] ` typed at the start of a bullet or numbered item. */
export const TaskInListItem = Extension.create({
  name: 'taskInListItem',
  // Ahead of the stock rule, which would nest a second list inside the item.
  priority: 200,
  addInputRules() {
    return [
      new InputRule({
        find: /^\s*\[( |x)?\]\s$/,
        handler: ({ state, range }) => {
          const { $from } = state.selection
          if ($from.depth < 2 || $from.node(-1).type.name !== 'listItem') {
            return null
          }
          state.tr.delete(range.from, range.to)
          itemToTask(state.tr)
        },
      }),
    ]
  },
})

/** The third backtick opens a code block at once. */
export const FenceOnThirdBacktick = Extension.create({
  name: 'fenceOnThirdBacktick',
  priority: 200,
  addInputRules() {
    return [
      new InputRule({
        find: /^```$/,
        handler: ({ state, range }) => {
          const { codeBlock } = state.schema.nodes
          state.tr
            .delete(range.from, range.to)
            .setBlockType(range.from, range.from, codeBlock)
        },
      }),
    ]
  },
})

const ESCAPABLE = '`*_[]#~>+-'

/**
 * `\` before a Markdown sign writes the sign itself. Backslashes before
 * anything else stay, so Windows and `\\server` paths type normally.
 */
export function escapeCharacter(
  state: EditorState,
  from: number,
  to: number,
  text: string,
): Transaction | null {
  const $from = state.doc.resolve(from)
  if (from !== to || $from.parent.type.spec.code) return null
  if ($from.marks().some((mark) => mark.type.name === 'code')) return null
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\0')
  if (!before.endsWith('\\') || before.endsWith('\\\\')) return null
  // `1\.` keeps a line from becoming a numbered list.
  const afterNumber = text === '.' && /^\d+\\$/.test(before)
  if (!afterNumber && !ESCAPABLE.includes(text)) return null
  const node = state.schema.nodes.escapedChar.create(
    { char: text },
    null,
    $from.marks(),
  )
  return state.tr.replaceWith(from - 1, to, node)
}

/* ---- Collapsible headings (view only, not saved) ---- */

const FOLD_GUTTER_PX = 18
const foldKey = new PluginKey<number[]>('headingFold')

function foldDecorations(doc: PmNode, folded: number[]): DecorationSet {
  const out: Decoration[] = []
  let hideBelow = 0
  doc.forEach((node, pos) => {
    const level = node.type.name === 'heading' ? Number(node.attrs.level) : 0
    if (hideBelow && level && level <= hideBelow) hideBelow = 0
    if (hideBelow) {
      out.push(
        Decoration.node(pos, pos + node.nodeSize, { class: 'note-fold-hidden' }),
      )
    } else if (level && folded.includes(pos)) {
      hideBelow = level
      out.push(
        Decoration.node(pos, pos + node.nodeSize, { class: 'is-collapsed' }),
      )
    }
  })
  return DecorationSet.create(doc, out)
}

function toggleFoldAt(view: EditorView, event: MouseEvent): boolean {
  const target = event.target
  if (!(target instanceof HTMLElement)) return false
  const heading = target.closest('h1,h2,h3,h4,h5,h6')
  if (!(heading instanceof HTMLElement) || heading.parentElement !== view.dom) {
    return false
  }
  if (event.clientX - heading.getBoundingClientRect().left > FOLD_GUTTER_PX) {
    return false
  }
  event.preventDefault()
  view.dispatch(view.state.tr.setMeta(foldKey, view.posAtDOM(heading, 0) - 1))
  return true
}

export const HeadingFold = Extension.create({
  name: 'headingFold',
  addProseMirrorPlugins() {
    return [
      new Plugin<number[]>({
        key: foldKey,
        state: {
          init: () => [],
          apply(tr, folded) {
            const toggled: number | undefined = tr.getMeta(foldKey)
            let next = folded
            if (tr.docChanged) {
              next = folded.flatMap((pos) => {
                const mapped = tr.mapping.mapResult(pos)
                return !mapped.deleted &&
                  tr.doc.nodeAt(mapped.pos)?.type.name === 'heading'
                  ? [mapped.pos]
                  : []
              })
            }
            if (toggled == null) return next
            return next.includes(toggled)
              ? next.filter((pos) => pos !== toggled)
              : [...next, toggled]
          },
        },
        props: {
          decorations(state) {
            return foldDecorations(state.doc, foldKey.getState(state) ?? [])
          },
          handleDOMEvents: { mousedown: toggleFoldAt },
        },
      }),
    ]
  },
})
