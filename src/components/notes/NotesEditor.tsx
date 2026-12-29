import {
  useEffect,
  useRef,
  useState,
} from 'react'
import { Editor } from '@tiptap/core'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import { openExternalUrl } from '../../db/desktopStore'
import { codeBlockView } from '../../lib/editor/codeBlockView'
import {
  escapeCharacter,
  FenceOnThirdBacktick,
  HeadingFold,
  TaskInListItem,
  wrapSelection,
} from '../../lib/editor/editingExtensions'
import { entityLabel, entityNames } from '../../lib/editor/entityLink'
import { ENTITY_REFRESH, entityLinkView } from '../../lib/editor/entityLinkView'
import { useApp } from '../../app/AppContext'
import {
  markdownExtensions,
  noteMarkdown,
} from '../../lib/editor/markdownExtensions'
import { handleNoteKey } from '../../lib/editor/keys'
import {
  blockRows,
  entityRows,
  menuAt,
  pointAt,
  type Menu,
  type MenuRow,
  type Point,
} from '../../lib/editor/menu'
import { tr } from '../../lib/i18n/tr'
import { FormatBubble, LinkForm, TypingMenu } from './NotesEditorPopups'
import { linkHref } from '../fields/EntityLinksSection'
import { spellcheckPref } from '../../lib/appPrefs'
import { usePref } from '../../hooks/usePref'

type Props = {
  value: string
  onChange: (next: string) => void
  rows?: number
  'aria-label'?: string
  autoFocus?: boolean
}

type LinkTarget = Point & { from: number; to: number; url: string }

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
  const [link, setLink] = useState<LinkTarget | null>(null)

  const app = useApp()
  const appRef = useRef(app)
  appRef.current = app

  const choices = !menu
    ? []
    : menu.kind === 'block'
      ? blockRows(menu.query)
      : entityRows(menu.query, app.tree)

  // Read by the key handler, which is created once with the editor.
  const menuRef = useRef({ menu, choices, index: menuIndex })
  menuRef.current = { menu, choices, index: menuIndex }

  const runRow = (row: MenuRow) => {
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

  const onKeyDown = (e: KeyboardEvent): boolean => {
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

    const mod = (e.ctrlKey || e.metaKey) && !e.altKey
    const key = e.key.toLowerCase()
    // Select only this editor's contents, not the whole page.
    if (mod && key === 'a') {
      e.stopPropagation()
      return false
    }
    if (mod && !e.shiftKey && key === 'k') {
      openLinkForm(editor)
      return handled()
    }
    return handleNoteKey(editor, e) && handled()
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
        handleKeyDown: (_view, e) => onKeyDown(e),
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
          appRef.current.open({ kind, id })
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
        appRef.current.typing(() => onChangeRef.current(markdown))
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

  const { tick } = app
  useEffect(() => {
    editorRef.current?.view.dom
      .querySelectorAll('.entity-link')
      .forEach((el) => el.dispatchEvent(new CustomEvent(ENTITY_REFRESH)))
  }, [tick])

  useEffect(() => {
    if (editorRef.current) editorRef.current.view.dom.spellcheck = spellcheck
  }, [spellcheck])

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
        <FormatBubble at={bubble} editor={() => editorRef.current} onLink={openLinkForm} />
      ) : null}
      {menu && (choices.length || menu.kind === 'entity') ? (
        <TypingMenu at={menu} rows={choices} index={menuIndex} onRun={runRow} />
      ) : null}
      {link ? (
        <LinkForm
          at={link}
          url={link.url}
          onChange={(url) => setLink({ ...link, url })}
          onApply={applyLink}
          onClose={(refocus) => {
            setLink(null)
            if (refocus) editorRef.current?.commands.focus()
          }}
        />
      ) : null}
    </div>
  )
}
