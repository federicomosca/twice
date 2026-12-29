/**
 * What a note can contain, and how each part is read from and written to
 * Markdown. No DOM here: the editor and the round-trip tests share this list.
 */
import {
  Node,
  type Editor,
  type JSONContent,
  type NodeViewRenderer,
} from '@tiptap/core'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight'
import { Image } from '@tiptap/extension-image'
import { Paragraph } from '@tiptap/extension-paragraph'
import { TableKit } from '@tiptap/extension-table'
import { Markdown, MarkdownManager } from '@tiptap/markdown'
import { StarterKit } from '@tiptap/starter-kit'
import powershell from 'highlight.js/lib/languages/powershell'
import { common, createLowlight } from 'lowlight'
import { tr } from '../i18n/tr'
import { entityLink } from './entityLink'

const highlighter = createLowlight({ ...common, powershell })
// A block with no language stays uncoloured; the library would guess one.
const lowlight = {
  ...highlighter,
  highlightAuto: () => ({ type: 'root' as const, children: [] }),
}

type TextEncoder = (
  this: MarkdownManager,
  text: string,
  node: JSONContent,
  parentNode?: JSONContent,
) => string

/**
 * The library escapes every `_ * [ ] \ < > &`, which would turn a stored
 * `C:\Users\my_file` into `C:\\Users\\my\_file`. Escape only when the plain
 * text would be read back as something else.
 */
function keepPlainTextPlain() {
  const proto = MarkdownManager.prototype as unknown as {
    encodeTextForMarkdown: TextEncoder
  }
  const escape = proto.encodeTextForMarkdown
  proto.encodeTextForMarkdown = function (text, node, parentNode) {
    const escaped = escape.call(this, text, node, parentNode)
    if (escaped === text) return text
    // Wrapped in letters so that only the inline syntax is being tested.
    const probe = `x ${text} x`
    const blocks = this.parse(probe).content ?? []
    const parts = blocks[0]?.content ?? []
    const unchanged =
      blocks.length === 1 &&
      blocks[0].type === 'paragraph' &&
      parts.every((p) => p.type === 'text' && !p.marks?.length) &&
      parts.map((p) => p.text).join('') === probe
    return unchanged ? text : escaped
  }
}

/**
 * HTML written in a note is text, as it always was: turning it into formatting
 * would drop the tags from the stored note on the next edit.
 */
function keepHtmlAsText() {
  const proto = MarkdownManager.prototype as unknown as {
    parseHTMLToken: (token: { raw?: string; block?: boolean }) => unknown
    htmlAsLiteralText: (html: string, isBlock: boolean) => unknown
  }
  proto.parseHTMLToken = function (token) {
    return this.htmlAsLiteralText(token.raw ?? '', !!token.block)
  }
}

keepPlainTextPlain()
keepHtmlAsText()

/**
 * A character typed after `\`. It is not text to the typing rules, so it can
 * neither open nor close any formatting, and it is stored with its backslash.
 */
const EscapedChar = Node.create({
  name: 'escapedChar',
  inline: true,
  group: 'inline',
  atom: true,
  selectable: false,
  addAttributes: () => ({ char: { default: '' } }),
  parseHTML: () => [
    {
      tag: 'span[data-escaped]',
      getAttrs: (el) => ({ char: el.textContent }),
    },
  ],
  renderHTML: ({ node }) => ['span', { 'data-escaped': '' }, node.attrs.char],
  renderMarkdown: (node) => `\\${node.attrs?.char ?? ''}`,
})

const stockParagraph = Paragraph.config.renderMarkdown as (
  ...args: unknown[]
) => string
const stockParse = Paragraph.config.parseMarkdown!

/** A paragraph that only looks like a list, title or quote keeps a `\`. */
const PlainParagraph = Paragraph.extend({
  // The library takes an image out of a paragraph with nothing else in it. Here
  // images are part of the text: a note with one outside would not be valid.
  parseMarkdown(token, helpers) {
    const tokens = token.tokens ?? []
    return tokens.length === 1 && tokens[0].type === 'image'
      ? helpers.createNode('paragraph', undefined, helpers.parseInline(tokens))
      : stockParse.call(this, token, helpers)
  },
  renderMarkdown: (node, helpers, context) =>
    String(stockParagraph(node, helpers, context))
      .replace(/^(?=#{1,6}(\s|$)|[-+*](\s|$)|>|```|~~~|---\s*$)/gm, '\\')
      .replace(/^(\d+)([.)])(?=\s|$)/gm, '$1\\$2'),
})

/** The note as it is stored, without the empty lines left at its end. */
export function noteMarkdown(editor: Editor): string {
  return editor.getMarkdown().replace(/(?:\s|&nbsp;)+$/, '')
}

export function markdownExtensions(views: {
  codeBlock?: NodeViewRenderer
  entityLink?: NodeViewRenderer
} = {}) {
  return [
    StarterKit.configure({
      codeBlock: false,
      paragraph: false,
      // Markdown has no underline.
      underline: false,
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        defaultProtocol: 'https',
        // Links to things inside the app, for the next feature.
        protocols: ['twice'],
      },
    }),
    PlainParagraph,
    EscapedChar,
    entityLink(views.entityLink),
    CodeBlockLowlight.extend(
      views.codeBlock ? { addNodeView: () => views.codeBlock! } : {},
    ).configure({
      lowlight,
      enableTabIndentation: true,
      tabSize: 2,
    }),
    TaskList,
    TaskItem.configure({
      nested: true,
      a11y: { checkboxLabel: (node) => `${tr('Checkbox')}: ${node.textContent}` },
    }),
    // Not offered in the menus yet, but notes imported from Obsidian have them.
    TableKit,
    Image.configure({ inline: true }),
    Markdown.configure({ indentation: { style: 'space', size: 2 } }),
  ]
}
