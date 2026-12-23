import { tr } from '../lib/i18n/tr'
import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react'
import { useSpellcheck } from '../hooks/useSpellcheck'
import { shortcutFor } from '../lib/shortcutPref'
import {
  matchMarkdownListPrefix,
  notesHtmlToMarkdown,
  notesMarkdownToHtml,
} from '../lib/notesFormat'

type Props = {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  rows?: number
  'aria-label'?: string
  autoFocus?: boolean
}

const CHECKBOX_PREFIX_RE = /^\s*\[[ xX]\]\s*/
const HEADING_TAGS = new Set(['H1', 'H2', 'H3'])
const FOLD_GUTTER_PX = 18

function closestBlock(node: Node | null, root: HTMLElement): HTMLElement | null {
  let cur: Node | null = node
  while (cur && cur !== root) {
    if (cur.nodeType === Node.ELEMENT_NODE) {
      const el = cur as HTMLElement
      const tag = el.tagName
      if (tag === 'LI' || tag === 'P' || tag === 'DIV' || HEADING_TAGS.has(tag)) {
        if (root.contains(el)) return el
      }
    }
    cur = cur.parentNode
  }
  return null
}

function headingLevel(el: Element | null): 1 | 2 | 3 | 0 {
  if (!el || el.nodeType !== Node.ELEMENT_NODE) return 0
  const tag = (el as HTMLElement).tagName
  if (tag === 'H1') return 1
  if (tag === 'H2') return 2
  if (tag === 'H3') return 3
  return 0
}

function placeCaretAfter(node: Node) {
  const range = document.createRange()
  range.setStartAfter(node)
  range.collapse(true)
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(range)
}

/** Insert a real checkbox input (not literal "[ ]" text) on a list item. */
function ensureCheckbox(li: HTMLElement) {
  const existing = Array.from(li.childNodes).find(
    (n) =>
      n.nodeType === Node.ELEMENT_NODE &&
      (n as HTMLElement).tagName === 'INPUT' &&
      (n as HTMLInputElement).type === 'checkbox',
  )
  if (existing) {
    placeCaretAfter(existing)
    return
  }

  // Strip legacy literal "[ ]" / "[x]" text prefix if present.
  const first = li.firstChild
  if (first?.nodeType === Node.TEXT_NODE) {
    const t = first.textContent ?? ''
    const m = t.match(CHECKBOX_PREFIX_RE)
    if (m) {
      first.textContent = t.slice(m[0].length)
      if (first.textContent === '') li.removeChild(first)
    }
  }

  const input = document.createElement('input')
  input.type = 'checkbox'
  input.className = 'task-list-item-checkbox'
  input.contentEditable = 'false'
  li.classList.add('task-list-item')
  li.dataset.checked = 'false'
  li.insertBefore(input, li.firstChild)

  // Keep a text node after the checkbox so the caret has somewhere to go.
  if (!input.nextSibling || input.nextSibling.nodeType !== Node.TEXT_NODE) {
    li.insertBefore(document.createTextNode('\u00a0'), input.nextSibling)
  }
  placeCaretAfter(input)
}

function insertCheckboxList(root: HTMLElement) {
  document.execCommand('insertUnorderedList')
  const sel = window.getSelection()
  if (!sel || !sel.rangeCount) return
  const li = closestBlock(sel.anchorNode, root)
  if (li && li.tagName === 'LI') ensureCheckbox(li)
}

/** Turn a paragraph that starts with `- ` / `1. ` into a real list, then Enter continues it. */
function convertMarkdownListOnEnter(
  root: HTMLElement,
): false | 'continue' | 'start' {
  const sel = window.getSelection()
  if (!sel || !sel.rangeCount || !sel.isCollapsed) return false
  const block = closestBlock(sel.anchorNode, root)
  if (!block || block.tagName === 'LI') return false
  if (block.tagName !== 'P' && block.tagName !== 'DIV') return false
  const matched = matchMarkdownListPrefix(block.innerText)
  if (!matched) return false
  block.textContent = matched.rest
  placeCaretIn(block, true)
  document.execCommand(
    matched.ordered ? 'insertOrderedList' : 'insertUnorderedList',
  )
  return matched.rest ? 'continue' : 'start'
}

function placeCaretIn(el: HTMLElement, atEnd = false) {
  const range = document.createRange()
  range.selectNodeContents(el)
  range.collapse(!atEnd)
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(range)
}

/** Hide/show blocks under a heading until the next same-or-higher heading. */
function applyHeadingFold(heading: HTMLElement, collapsed: boolean) {
  const level = headingLevel(heading)
  if (!level) return
  heading.classList.toggle('is-collapsed', collapsed)
  heading.setAttribute('aria-expanded', collapsed ? 'false' : 'true')

  let sibling = heading.nextElementSibling
  while (sibling) {
    const nextLevel = headingLevel(sibling)
    if (nextLevel && nextLevel <= level) break
    sibling.classList.toggle('note-fold-hidden', collapsed)
    sibling = sibling.nextElementSibling
  }
}

function refreshFolds(root: HTMLElement) {
  // Clear fold hiding, then re-apply from each collapsed heading.
  for (const child of Array.from(root.children)) {
    child.classList.remove('note-fold-hidden')
  }
  for (const child of Array.from(root.children)) {
    if (
      HEADING_TAGS.has(child.tagName) &&
      child.classList.contains('is-collapsed')
    ) {
      applyHeadingFold(child as HTMLElement, true)
    }
  }
}

function toggleHeadingFold(heading: HTMLElement) {
  const next = !heading.classList.contains('is-collapsed')
  applyHeadingFold(heading, next)
}

function moveBlock(root: HTMLElement, direction: 'up' | 'down'): boolean {
  const sel = window.getSelection()
  if (!sel || !sel.rangeCount || !root.contains(sel.anchorNode)) return false
  const block = closestBlock(sel.anchorNode, root)
  if (!block || !root.contains(block)) return false

  const sibling =
    direction === 'up' ? block.previousElementSibling : block.nextElementSibling
  if (!sibling) return false

  if (direction === 'up') {
    block.parentElement?.insertBefore(block, sibling)
  } else {
    block.parentElement?.insertBefore(sibling, block)
  }

  placeCaretIn(block)
  refreshFolds(root)
  return true
}

/**
 * Set the current block to H1/H2/H3. Same level again → paragraph.
 * Works for paragraphs, divs, and existing headings (not list items as list).
 */
function setHeadingLevel(root: HTMLElement, level: 1 | 2 | 3): boolean {
  const sel = window.getSelection()
  if (!sel || !sel.rangeCount || !root.contains(sel.anchorNode)) {
    // Empty / no selection: insert a heading at the end.
    const h = document.createElement(`h${level}`)
    h.appendChild(document.createElement('br'))
    root.appendChild(h)
    placeCaretIn(h)
    return true
  }

  let block = closestBlock(sel.anchorNode, root)
  if (!block) return false

  // List items: promote out of the list into a heading.
  if (block.tagName === 'LI') {
    const text = (block.textContent ?? '').replace(CHECKBOX_PREFIX_RE, '').trim()
    const h = document.createElement(`h${level}`)
    if (text) h.textContent = text
    else h.appendChild(document.createElement('br'))

    const list = block.parentElement
    if (list && (list.tagName === 'UL' || list.tagName === 'OL')) {
      list.parentElement?.insertBefore(h, list)
      block.remove()
      if (!list.querySelector('li')) list.remove()
    } else {
      block.replaceWith(h)
    }
    placeCaretIn(h, true)
    refreshFolds(root)
    return true
  }

  const current = headingLevel(block)
  if (current === level) {
    // Toggle off → paragraph.
    const p = document.createElement('p')
    p.innerHTML = block.innerHTML || '<br>'
    block.replaceWith(p)
    placeCaretIn(p, true)
    refreshFolds(root)
    return true
  }

  const h = document.createElement(`h${level}`)
  h.innerHTML = block.innerHTML || '<br>'
  // Preserve collapsed state when changing level.
  if (block.classList.contains('is-collapsed')) {
    h.classList.add('is-collapsed')
  }
  block.replaceWith(h)
  placeCaretIn(h, true)
  refreshFolds(root)
  return true
}

/**
 * Note editor with real list formatting (bullets, nested levels).
 * Tab / Shift+Tab indent and outdent list items; stored as markdown.
 * Spellcheck follows Settings (default off).
 * Enter after `- ` / `1. ` starts a list.
 * Editor shortcuts (checkbox, lists, move line, headings) come from
 * lib/shortcutPref; a heading of the same level toggles back to paragraph.
 * Click the fold gutter on a heading to collapse/expand its section.
 */
export function NotesEditor({
  value,
  onChange,
  placeholder = tr('Note…'),
  rows = 8,
  'aria-label': ariaLabel = tr('Note'),
  autoFocus = false,
}: Props) {
  const { spellcheck } = useSpellcheck()
  const ref = useRef<HTMLDivElement>(null)
  const lastEmitted = useRef(value)
  const focused = useRef(false)

  useEffect(() => {
    const el = ref.current
    if (!el || focused.current) return
    if (value === lastEmitted.current) return
    el.innerHTML = notesMarkdownToHtml(value)
    lastEmitted.current = value
  }, [value])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.innerHTML = notesMarkdownToHtml(value)
    lastEmitted.current = value
    if (autoFocus) {
      el.focus()
      focused.current = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const emit = () => {
    const el = ref.current
    if (!el) return
    const md = notesHtmlToMarkdown(el)
    lastEmitted.current = md
    if (md !== value) onChange(md)
  }

  const onMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    const t = e.target
    if (t instanceof HTMLInputElement && t.type === 'checkbox') {
      // Keep focus/caret in the editor; let the real click toggle the input.
      e.preventDefault()
      return
    }

    const root = ref.current
    if (!root) return
    const block = closestBlock(t as Node | null, root)
    if (!block || !HEADING_TAGS.has(block.tagName)) return

    const rect = block.getBoundingClientRect()
    if (e.clientX - rect.left > FOLD_GUTTER_PX) return

    e.preventDefault()
    e.stopPropagation()
    toggleHeadingFold(block)
  }

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const t = e.target
    if (!(t instanceof HTMLInputElement) || t.type !== 'checkbox') return
    e.stopPropagation()
    const li = t.closest('li')
    if (li) {
      li.dataset.checked = t.checked ? 'true' : 'false'
      li.classList.add('task-list-item')
    }
    emit()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      // Select only this editor’s contents — not the whole page.
      e.preventDefault()
      e.stopPropagation()
      const el = ref.current
      if (!el) return
      const range = document.createRange()
      range.selectNodeContents(el)
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(range)
      return
    }

    const action = shortcutFor(e.nativeEvent)
    const root = ref.current
    if (action && root) {
      const heading = (
        { heading1: 1, heading2: 2, heading3: 3 } as const
      )[action as 'heading1' | 'heading2' | 'heading3']
      const handled = () => {
        e.preventDefault()
        e.stopPropagation()
      }
      if (heading) {
        handled()
        if (setHeadingLevel(root, heading)) emit()
        return
      }
      if (action === 'checkbox') {
        handled()
        const sel = window.getSelection()
        const block =
          sel && sel.rangeCount ? closestBlock(sel.anchorNode, root) : null
        if (block?.tagName === 'LI') {
          ensureCheckbox(block)
        } else {
          insertCheckboxList(root)
        }
        emit()
        return
      }
      if (action === 'bulletList' || action === 'numberedList') {
        handled()
        document.execCommand(
          action === 'bulletList' ? 'insertUnorderedList' : 'insertOrderedList',
        )
        emit()
        return
      }
      if (action === 'moveUp' || action === 'moveDown') {
        handled()
        if (moveBlock(root, action === 'moveUp' ? 'up' : 'down')) emit()
        return
      }
    }

    if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const converted = root ? convertMarkdownListOnEnter(root) : false
      if (converted) {
        e.preventDefault()
        e.stopPropagation()
        if (converted === 'continue') document.execCommand('insertParagraph')
        emit()
        return
      }
    }

    if (e.key !== 'Tab') return
    e.preventDefault()
    const cmd = e.shiftKey ? 'outdent' : 'indent'
    // Legacy execCommand is still the most reliable built-in list indent.
    document.execCommand(cmd)
    emit()
  }

  const minHeight = `${Math.max(rows, 3) * 1.45}rem`

  return (
    <div
      ref={ref}
      className="notes-editor"
      contentEditable
      role="textbox"
      aria-multiline="true"
      aria-label={ariaLabel}
      data-placeholder={placeholder}
      spellCheck={spellcheck}
      style={{ minHeight }}
      onFocus={() => {
        focused.current = true
      }}
      onBlur={() => {
        focused.current = false
        emit()
      }}
      onInput={emit}
      onMouseDown={onMouseDown}
      onClick={onClick}
      onKeyDown={onKeyDown}
      suppressContentEditableWarning
    />
  )
}
