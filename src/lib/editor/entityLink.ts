/**
 * A link to something inside the app, stored as
 * `[name](twice://<kind>/<id>)`. Shown with the current name of its target.
 */
import { Node, type NodeViewRenderer } from '@tiptap/core'

const ENTITY_KINDS = [
  'account',
  'project',
  'topic',
  'item',
  'note',
  'book-page',
  'progress-report',
] as const

export type EntityKind = (typeof ENTITY_KINDS)[number]

const ADDRESS = new RegExp(
  `^\\[((?:\\\\.|[^\\[\\]\\\\])*)\\]\\(twice://(${ENTITY_KINDS.join('|')})/([\\w-]+)\\)`,
)

/**
 * Set by the editor, which can read the vault. Null: the target is gone, and
 * the name stored in the link is all that is left.
 */
export const entityNames = {
  lookup: (_kind: EntityKind, _id: string): string | null => null,
}

export function entityLabel(attrs: Record<string, unknown>): string {
  return (
    entityNames.lookup(attrs.kind as EntityKind, String(attrs.id)) ??
    String(attrs.label)
  )
}

export function entityLink(view?: NodeViewRenderer) {
  return Node.create({
    name: 'entityLink',
    inline: true,
    group: 'inline',
    atom: true,
    // A click opens it; selected, the next key typed would replace it.
    selectable: false,
    addAttributes: () => ({
      kind: { default: 'item' },
      id: { default: '' },
      label: { default: '' },
    }),
    parseHTML: () => [
      {
        tag: 'span[data-entity]',
        getAttrs: (el) => ({
          kind: el.getAttribute('data-entity'),
          id: el.getAttribute('data-id'),
          label: el.textContent,
        }),
      },
    ],
    renderHTML: ({ node }) => [
      'span',
      { 'data-entity': node.attrs.kind, 'data-id': node.attrs.id },
      node.attrs.label,
    ],
    ...(view ? { addNodeView: () => view } : {}),

    markdownTokenizer: {
      name: 'entityLink',
      level: 'inline',
      start: (src: string) => src.indexOf('['),
      tokenize(src: string) {
        const found = ADDRESS.exec(src)
        if (!found) return undefined
        const [raw, label, kind, id] = found
        return {
          type: 'entityLink',
          raw,
          attributes: { kind, id, label: label.replace(/\\(.)/g, '$1') },
        }
      },
    },
    parseMarkdown: (token, helpers) =>
      helpers.createNode('entityLink', token.attributes),
    renderMarkdown: (node) => {
      const attrs = node.attrs ?? {}
      const label = entityLabel(attrs).replace(/[[\]\\]/g, '\\$&')
      return `[${label}](twice://${attrs.kind}/${attrs.id})`
    },
  })
}
