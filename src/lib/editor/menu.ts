/** The menus that open while typing in a note: `/` for blocks, `[[` for links. */
import type { Editor } from '@tiptap/core'
import type { EditorView } from '@tiptap/pm/view'
import type { TreeAccount, TreeProject } from '../../db/types'
import { tr } from '../i18n/tr'
import { buildHits, rankHits } from '../quickSearch'

/** A place in the editor, relative to its wrapper. */
export type Point = { top: number; left: number }

/** An open menu: what was typed starts at `from`. */
export type Menu = Point & { kind: 'block' | 'entity'; from: number; query: string }

export type MenuRow = {
  id: string
  label: string
  /** Second, quieter text. */
  detail?: string
  run: (editor: Editor) => void
}

/** Blocks offered by the `/` menu. */
const BLOCKS: MenuRow[] = [
  ...([1, 2, 3] as const).map((level) => ({
    id: `h${level}`,
    label: `Heading H${level}`,
    run: (e: Editor) => e.chain().focus().setHeading({ level }).run(),
  })),
  {
    id: 'bullet',
    label: 'Bullet list',
    run: (e) => e.chain().focus().toggleBulletList().run(),
  },
  {
    id: 'number',
    label: 'Numbered list',
    run: (e) => e.chain().focus().toggleOrderedList().run(),
  },
  {
    id: 'check',
    label: 'Checkbox',
    run: (e) => e.chain().focus().toggleTaskList().run(),
  },
  {
    id: 'quote',
    label: 'Quote',
    run: (e) => e.chain().focus().toggleBlockquote().run(),
  },
  {
    id: 'code',
    label: 'Code block',
    run: (e) => e.chain().focus().setCodeBlock().run(),
  },
  {
    id: 'rule',
    label: 'Divider',
    run: (e) => e.chain().focus().setHorizontalRule().run(),
  },
]

/** The blocks whose name matches what was typed after `/`. */
export function blockRows(query: string): MenuRow[] {
  const q = query.toLowerCase()
  return BLOCKS.map((block) => ({ ...block, label: tr(block.label) })).filter(
    ({ id, label }) => id.startsWith(q) || label.toLowerCase().includes(q),
  )
}

/** The accounts, projects, Items, notes… that match what was typed after `[[`. */
export function entityRows(
  query: string,
  tree: TreeAccount[],
  unassigned: TreeProject[],
): MenuRow[] {
  return rankHits(buildHits(tree, unassigned), query, 8).map((hit) => ({
    id: hit.id,
    label: hit.title,
    detail: hit.subtitle,
    run: (e) => {
      const id = 'id' in hit.selection ? String(hit.selection.id) : ''
      e.chain()
        .focus()
        .insertContent([
          { type: 'entityLink', attrs: { kind: hit.selection.kind, id, label: hit.title } },
          { type: 'text', text: ' ' },
        ])
        .run()
    },
  }))
}

/** Position under a document offset, relative to the editor's wrapper. */
export function pointAt(view: EditorView, pos: number): Point {
  const at = view.coordsAtPos(pos)
  const box = view.dom.parentElement!.parentElement!.getBoundingClientRect()
  return {
    top: at.bottom - box.top + 4,
    left: Math.max(0, Math.min(at.left - box.left, box.width - 260)),
  }
}

/** `/word` alone on a line, or `[[words` before the caret. */
export function menuAt(editor: Editor): Menu | null {
  const { selection } = editor.state
  const { $from } = selection
  if (!selection.empty || $from.parent.type.spec.code) return null
  if ($from.marks().some((mark) => mark.type.name === 'code')) return null
  // One placeholder per link or line break keeps offsets and positions equal.
  const text = $from.parent.textBetween(0, $from.parentOffset, undefined, '\0')
  const entity = /\[\[([^[\]\0]{0,60})$/.exec(text)
  const block =
    $from.parent.type.name === 'paragraph'
      ? /^\/([\p{L}\d]*)$/u.exec(text)
      : null
  const found = entity ?? block
  if (!found) return null
  const from = $from.start() + found.index
  return {
    kind: entity ? 'entity' : 'block',
    from,
    query: found[1],
    ...pointAt(editor.view, from),
  }
}
