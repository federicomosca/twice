import {
  useContext,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from 'react'
import { Editor } from '@tiptap/core'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { openExternalUrl } from '../db/desktopStore'
import { codeBlockView } from '../lib/editor/codeBlockView'
import {
  clearFormatting,
  deleteLine,
  escapeCharacter,
  FenceOnThirdBacktick,
  HeadingFold,
  cycleCheckbox,
  moveBlock,
  TaskInListItem,
  wrapSelection,
} from '../lib/editor/editingExtensions'
import { entityLabel, entityNames } from '../lib/editor/entityLink'
import { ENTITY_REFRESH, entityLinkView } from '../lib/editor/entityLinkView'
import { EntityLinksContext } from '../lib/entityLinksContext'
import {
  markdownExtensions,
  noteMarkdown,
} from '../lib/editor/markdownExtensions'
import { tr } from '../lib/i18n/tr'
import { shortcutFor } from '../lib/shortcutPref'
import { linkHref } from './EntityLinksSection'
import { spellcheckPref } from '../lib/appPrefs'
import { usePref } from '../hooks/usePref'

type Props = {
  value: string
  onChange: (next: string) => void
  rows?: number
  'aria-label'?: string
  autoFocus?: boolean
}

type Point = { top: number; left: number }
/** `/` for a block, `[[` for a link to something in the app. */
type Menu = Point & { kind: 'block' | 'entity'; from: number; query: string }
type LinkForm = Point & { from: number; to: number; url: string }

type Command = {
  id: string
  label: string
  /** Second, quieter text of a menu row. */
  detail?: string
  run: (editor: Editor) => void
}

/** Blocks offered by the `/` menu. */
const BLOCKS: Command[] = [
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

function matchingBlocks(query: string): Command[] {
  const q = query.toLowerCase()
  return BLOCKS.filter(
    (b) => b.id.startsWith(q) || tr(b.label).toLowerCase().includes(q),
  )
}

/** Position under a document offset, relative to the editor's wrapper. */
function pointAt(view: EditorView, pos: number): Point {
  const at = view.coordsAtPos(pos)
  const box = view.dom.parentElement!.parentElement!.getBoundingClientRect()
  return {
    top: at.bottom - box.top + 4,
    left: Math.max(0, Math.min(at.left - box.left, box.width - 260)),
  }
}

/** `/word` alone on a line, or `[[words` before the caret. */
function menuAt(editor: Editor): Menu | null {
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

/**
 * Rich note editor (Tiptap), stored as Markdown.
 * Markdown typed at the start of a line becomes the block; `/` lists them;
 * brackets and quotes surround a selection; Ctrl+K adds a web link.
 * `[[` links an account, project, Item, note… of this vault.
 * The other editor shortcuts come from lib/shortcutPref.
 * Give it a `key` per record, so undo never crosses from one to another.
 */
export function NotesEditor({
  value,
  onChange,
  rows = 8,
  'aria-label': ariaLabel = tr('Note'),
  autoFocus = false,
}: Props) {
  const [spellcheck] = usePref(spellcheckPref)
  const host = useRef<HTMLDivElement>(null)
  const editorRef = useRef<Editor | null>(null)
  const lastEmitted = useRef(value)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const [bubble, setBubble] = useState<Point | null>(null)
  const [menu, setMenu] = useState<Menu | null>(null)
  const [menuIndex, setMenuIndex] = useState(0)
  const [link, setLink] = useState<LinkForm | null>(null)

  const links = useContext(EntityLinksContext)
  const linksRef = useRef(links)
  linksRef.current = links

  const rowsFor = (open: Menu): Command[] => {
    if (open.kind === 'block') return matchingBlocks(open.query)
    return (linksRef.current?.search(open.query) ?? []).slice(0, 8).map((hit) => ({
      id: hit.id,
      label: hit.title,
      detail: hit.subtitle,
      run: (e) => {
        const id = 'id' in hit.selection ? String(hit.selection.id) : ''
        e.chain()
          .focus()
          .insertContent([
            {
              type: 'entityLink',
              attrs: { kind: hit.selection.kind, id, label: hit.title },
            },
            { type: 'text', text: ' ' },
          ])
          .run()
      },
    }))
  }
  const choices = menu ? rowsFor(menu) : []

  // Read by the key handler, which is created once with the editor.
  const menuRef = useRef({ menu, choices, index: menuIndex })
  menuRef.current = { menu, choices, index: menuIndex }

  const runRow = (row: Command) => {
    const editor = editorRef.current
    const open = menuRef.current.menu
    if (!editor || !open) return
    editor
      .chain()
      .deleteRange({ from: open.from, to: editor.state.selection.from })
      .run()
    row.run(editor)
    setMenu(null)
  }

  const openLinkForm = (editor: Editor) => {
    if (editor.isActive('link')) {
      editor.commands.extendMarkRange('link')
    }
    const { from, to } = editor.state.selection
    setBubble(null)
    setLink({
      from,
      to,
      url: String(editor.getAttributes('link').href ?? ''),
      ...pointAt(editor.view, from),
    })
  }

  const onKeyDown = (view: EditorView, e: KeyboardEvent): boolean => {
    const editor = editorRef.current
    if (!editor) return false
    const handled = () => {
      e.preventDefault()
      e.stopPropagation()
      return true
    }

    const open = menuRef.current
    if (open.menu) {
      const count = open.choices.length
      if (e.key === 'Escape') {
        setMenu(null)
        return handled()
      }
      if (count && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        const step = e.key === 'ArrowDown' ? 1 : count - 1
        setMenuIndex((i) => (i + step) % count)
        return handled()
      }
      if (count && (e.key === 'Enter' || e.key === 'Tab')) {
        runRow(open.choices[open.index] ?? open.choices[0])
        return handled()
      }
    }

    const mod = e.ctrlKey || e.metaKey
    // Select only this editor's contents, not the whole page.
    if (mod && !e.altKey && e.key.toLowerCase() === 'a') {
      e.stopPropagation()
      return false
    }
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
      openLinkForm(editor)
      return handled()
    }

    const action = shortcutFor(e)
    if (action === 'heading1' || action === 'heading2' || action === 'heading3') {
      const level = action === 'heading1' ? 1 : action === 'heading2' ? 2 : 3
      if (editor.isActive('heading', { level })) {
        editor.commands.setParagraph()
      } else {
        editor.chain().clearNodes().setHeading({ level }).run()
      }
      return handled()
    }
    if (action === 'deleteLine') {
      view.dispatch(deleteLine(view.state))
      return handled()
    }
    if (action === 'clearFormat') {
      clearFormatting(editor)
      return handled()
    }
    if (action === 'bulletList') {
      editor.commands.toggleBulletList()
      return handled()
    }
    if (action === 'numberedList') {
      editor.commands.toggleOrderedList()
      return handled()
    }
    if (action === 'checkbox') {
      cycleCheckbox(editor)
      return handled()
    }
    if (action === 'moveUp' || action === 'moveDown') {
      const move = moveBlock(view.state, action === 'moveUp' ? 'up' : 'down')
      if (move) view.dispatch(move)
      return handled()
    }

    if (e.key === 'Tab' && !mod && !e.altKey) {
      // Code blocks and tables have their own Tab.
      if (editor.isActive('codeBlock') || editor.isActive('table')) return false
      const item = editor.isActive('taskItem') ? 'taskItem' : 'listItem'
      if (e.shiftKey) editor.commands.liftListItem(item)
      else editor.commands.sinkListItem(item)
      // Never let Tab leave the note half way through a list.
      return handled()
    }
    return false
  }

  useEffect(() => {
    const refresh = (editor: Editor) => {
      const open = menuAt(editor)
      if (open?.query !== menuRef.current.menu?.query) setMenuIndex(0)
      setMenu(open)
      const { selection } = editor.state
      setBubble(
        editor.isFocused &&
          selection instanceof TextSelection &&
          !selection.empty &&
          !editor.isActive('codeBlock')
          ? pointAt(editor.view, selection.from)
          : null,
      )
    }

    const editor = new Editor({
      element: host.current!,
      extensions: [
        ...markdownExtensions({
          codeBlock: codeBlockView,
          entityLink: entityLinkView,
        }),
        TaskInListItem,
        FenceOnThirdBacktick,
        HeadingFold,
      ],
      content: value,
      contentType: 'markdown',
      autofocus: autoFocus ? 'end' : false,
      editorProps: {
        attributes: {
          class: 'notes-editor',
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-label': ariaLabel,
        },
        handleKeyDown: onKeyDown,
        handleTextInput: (view, from, to, text) => {
          const own =
            wrapSelection(view.state, text) ??
            escapeCharacter(view.state, from, to, text)
          if (own) view.dispatch(own)
          return !!own
        },
        // Copied text keeps the escaped characters.
        clipboardTextSerializer: (slice) =>
          slice.content.textBetween(0, slice.content.size, '\n\n', (leaf) => {
            if (leaf.type.name === 'escapedChar') return leaf.attrs.char
            if (leaf.type.name === 'entityLink') return entityLabel(leaf.attrs)
            return '\n'
          }),
        handleClickOn: (_view, _pos, node, _nodePos, _event, direct) => {
          if (!direct || node.type.name !== 'entityLink') return false
          const { kind, id } = node.attrs
          if (entityNames.lookup(kind, id) == null) return false
          linksRef.current?.open({ kind, id })
          return true
        },
        handleClick: (_view, _pos, e) => {
          const anchor = (e.target as HTMLElement).closest('a')
          if (!anchor || !(e.ctrlKey || e.metaKey)) return false
          const href = anchor.getAttribute('href') ?? ''
          // Internal links are their own node; never hand twice:// to Windows.
          if (!href.startsWith('twice:')) void openExternalUrl(linkHref(href))
          return true
        },
      },
      // Only edits reach the record: opening a note never rewrites it.
      onUpdate: ({ editor }) => {
        const markdown = noteMarkdown(editor)
        lastEmitted.current = markdown
        onChangeRef.current(markdown)
      },
      onTransaction: ({ editor }) => refresh(editor),
      onFocus: ({ editor }) => refresh(editor),
      onBlur: () => {
        setBubble(null)
        setMenu(null)
      },
    })
    editorRef.current = editor
    lastEmitted.current = value
    return () => {
      editorRef.current = null
      editor.destroy()
    }
    // The editor lives as long as the component; `value` is synced below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const editor = editorRef.current
    if (!editor || editor.isFocused || value === lastEmitted.current) return
    lastEmitted.current = value
    // A fresh state, so that undo cannot bring the replaced text back.
    editor.view.updateState(
      EditorState.create({
        doc: editor.schema.nodeFromJSON(editor.markdown!.parse(value)),
        plugins: editor.state.plugins,
      }),
    )
  }, [value])

  // The arrows can move past what the menu shows: scroll with them.
  const menuList = useRef<HTMLUListElement>(null)
  useEffect(() => {
    menuList.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [menuIndex, menu?.query])

  const tick = links?.tick
  useEffect(() => {
    editorRef.current?.view.dom
      .querySelectorAll('.entity-link')
      .forEach((el) => el.dispatchEvent(new CustomEvent(ENTITY_REFRESH)))
  }, [tick])

  useEffect(() => {
    if (editorRef.current) editorRef.current.view.dom.spellcheck = spellcheck
  }, [spellcheck])

  const closeLinkForm = () => {
    setLink(null)
    editorRef.current?.commands.focus()
  }

  const applyLink = () => {
    const editor = editorRef.current
    if (!editor || !link) return
    const href = linkHref(link.url)
    const chain = editor
      .chain()
      .focus()
      .setTextSelection({ from: link.from, to: link.to })
    if (!href) chain.unsetLink().run()
    else if (link.from === link.to) {
      chain
        .insertContent({
          type: 'text',
          text: link.url.trim(),
          marks: [{ type: 'link', attrs: { href } }],
        })
        .run()
    } else chain.setLink({ href }).run()
    setLink(null)
  }

  const format = (label: string, title: string, run: (e: Editor) => void) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={() => editorRef.current && run(editorRef.current)}
    >
      {label}
    </button>
  )

  // Keep the selection while a menu button is pressed.
  const keepFocus = (e: MouseEvent) => e.preventDefault()

  return (
    <div
      className="notes-editor-wrap"
      onClick={(e) => {
        // Inside a <label>, a click must not be passed on to a button.
        if (!(e.target as HTMLElement).closest('input, select, button')) {
          e.preventDefault()
        }
      }}
    >
      <div
        ref={host}
        className="notes-editor-host"
        style={{ '--note-height': `${Math.max(rows, 3) * 1.45}rem` } as object}
      />

      {bubble && !link ? (
        <div
          className="notes-editor-pop notes-editor-bubble"
          style={bubble}
          onMouseDown={keepFocus}
        >
          {format('B', tr('Bold'), (e) => e.chain().focus().toggleBold().run())}
          {format('I', tr('Italic'), (e) =>
            e.chain().focus().toggleItalic().run(),
          )}
          {format('S', tr('Strikethrough'), (e) =>
            e.chain().focus().toggleStrike().run(),
          )}
          {format('</>', tr('Code'), (e) =>
            e.chain().focus().toggleCode().run(),
          )}
          {format(tr('Link'), tr('Link'), openLinkForm)}
        </div>
      ) : null}

      {menu && (choices.length || menu.kind === 'entity') ? (
        <ul
          ref={menuList}
          className="notes-editor-pop notes-editor-slash"
          style={{ top: menu.top, left: menu.left }}
          role="listbox"
          onMouseDown={keepFocus}
        >
          {choices.length ? (
            choices.map((row, i) => (
              <li key={row.id} role="option" aria-selected={i === menuIndex}>
                <button type="button" onClick={() => runRow(row)}>
                  {menu.kind === 'block' ? tr(row.label) : row.label}
                  {row.detail ? (
                    <span className="notes-editor-detail">{row.detail}</span>
                  ) : null}
                </button>
              </li>
            ))
          ) : (
            <li className="muted">{tr('No matches')}</li>
          )}
        </ul>
      ) : null}

      {link ? (
        <div
          className="notes-editor-pop notes-editor-link"
          style={{ top: link.top, left: link.left }}
        >
          <input
            autoFocus
            type="text"
            value={link.url}
            placeholder="https://…"
            aria-label={tr('Link address')}
            onChange={(e) => setLink({ ...link, url: e.target.value })}
            onBlur={(e) => {
              if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) {
                setLink(null)
              }
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== 'Escape') return
              e.preventDefault()
              e.stopPropagation()
              if (e.key === 'Enter') applyLink()
              else closeLinkForm()
            }}
          />
          <button type="button" onMouseDown={keepFocus} onClick={applyLink}>
            {tr('Apply')}
          </button>
        </div>
      ) : null}
    </div>
  )
}
