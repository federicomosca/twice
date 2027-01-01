/**
 * Notes for the team page, as a tree of a few known parts instead of HTML: the
 * page builds each one by itself. Pictures stay out, and a link into the app
 * becomes its text.
 */
import type { JSONContent } from '@tiptap/core'
import { MarkdownManager } from '@tiptap/markdown'
import { markdownExtensions } from '../editor/markdownExtensions'
import { scrubSecrets } from '../scrubSecrets'

/** `browser.js` has the same names. */
const BLOCKS = new Set([
  'paragraph', 'heading', 'blockquote', 'codeBlock', 'horizontalRule',
  'bulletList', 'orderedList', 'listItem', 'taskList', 'taskItem',
  'table', 'tableRow', 'tableHeader', 'tableCell',
])
const MARKS = new Set(['bold', 'italic', 'strike', 'code'])

export type NoteNode = {
  type: string
  text?: string
  marks?: string[]
  /** Of a web or mail link. */
  href?: string
  level?: number
  start?: number
  checked?: boolean
  content?: NoteNode[]
}

let manager: MarkdownManager | undefined

export function noteTree(markdown: string): NoteNode[] {
  manager ??= new MarkdownManager({ extensions: markdownExtensions() })
  return (manager.parse(scrubSecrets(markdown)).content ?? []).flatMap(convert)
}

const isInline = (node: NoteNode) => node.type === 'text' || node.type === 'hardBreak'

function convert({ type = '', text, attrs = {}, marks = [], content = [] }: JSONContent): NoteNode[] {
  if (type === 'hardBreak') return [{ type }]
  if (type === 'entityLink') return [{ type: 'text', text: String(attrs.label) }]
  if (type === 'escapedChar') return [{ type: 'text', text: String(attrs.char) }]
  if (type === 'text') {
    const href = String(marks.find((mark) => mark.type === 'link')?.attrs?.href ?? '')
    const own = marks.map((mark) => mark.type).filter((mark) => MARKS.has(mark))
    return [{
      type,
      text,
      ...(own.length > 0 ? { marks: own } : {}),
      ...(/^(https?|mailto):/i.test(href) ? { href } : {}),
    }]
  }
  const inside = withoutSecrets(content.flatMap(convert))
  if (!BLOCKS.has(type)) return inside
  const node: NoteNode = { type, content: inside }
  if (type === 'heading') node.level = Number(attrs.level)
  if (type === 'orderedList') node.start = Number(attrs.start ?? 1)
  if (type === 'taskItem') node.checked = Boolean(attrs.checked)
  return [node]
}

/** Formatting can split a secret (`**password**: x`): then the line stays as plain text. */
function withoutSecrets(nodes: NoteNode[]): NoteNode[] {
  if (!nodes.every(isInline)) return nodes
  const line = nodes.map((node) => node.text ?? '\n').join('')
  const clean = scrubSecrets(line)
  return clean === line ? nodes : [{ type: 'text', text: clean }]
}
