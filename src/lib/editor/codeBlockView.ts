/** A code block with its language menu and Copy button. */
import type { NodeViewRenderer } from '@tiptap/core'
import { tr } from '../i18n/tr'

const LANGUAGES: Array<[string, string]> = [
  ['bash', 'Bash'],
  ['csharp', 'C#'],
  ['css', 'CSS'],
  ['xml', 'HTML / XML'],
  ['java', 'Java'],
  ['javascript', 'JavaScript'],
  ['json', 'JSON'],
  ['markdown', 'Markdown'],
  ['powershell', 'PowerShell'],
  ['python', 'Python'],
  ['sql', 'SQL'],
  ['typescript', 'TypeScript'],
  ['yaml', 'YAML'],
]

/** Two sheets to copy, a tick once done. */
const icon = (shapes: string) =>
  `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>`
const COPY_ICON = icon(
  '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
)
const COPIED_ICON = icon('<path d="M20 6 9 17l-5-5"/>')

export const codeBlockView: NodeViewRenderer = ({ node, editor, getPos }) => {
  let current = node

  const dom = document.createElement('div')
  dom.className = 'code-block'

  const bar = document.createElement('div')
  bar.className = 'code-block-bar'
  bar.contentEditable = 'false'

  const select = document.createElement('select')
  select.setAttribute('aria-label', tr('Code language'))
  const addOption = (value: string, label: string) => {
    select.add(new Option(label, value))
  }
  addOption('', tr('Plain text'))
  for (const [value, label] of LANGUAGES) addOption(value, label)

  const showLanguage = (language: string) => {
    // A note written elsewhere may name one that is not in the menu (`js`).
    if (![...select.options].some((o) => o.value === language)) {
      addOption(language, language)
    }
    select.value = language
  }
  showLanguage(current.attrs.language ?? '')

  select.addEventListener('change', () => {
    const pos = getPos()
    if (pos == null) return
    editor.view.dispatch(
      editor.state.tr.setNodeMarkup(pos, undefined, {
        ...current.attrs,
        language: select.value || null,
      }),
    )
    editor.view.focus()
  })

  const copy = document.createElement('button')
  copy.type = 'button'
  copy.className = 'code-block-copy'
  const showCopy = (label: string, shapes: string) => {
    copy.title = label
    copy.setAttribute('aria-label', label)
    copy.innerHTML = shapes
  }
  showCopy(tr('Copy'), COPY_ICON)
  copy.addEventListener('click', () => {
    void navigator.clipboard.writeText(current.textContent).then(() => {
      showCopy(tr('Copied'), COPIED_ICON)
      window.setTimeout(() => showCopy(tr('Copy'), COPY_ICON), 1500)
    })
  })

  bar.append(select, copy)

  const pre = document.createElement('pre')
  const code = document.createElement('code')
  code.spellcheck = false
  pre.append(code)
  dom.append(bar, pre)

  return {
    dom,
    contentDOM: code,
    update(next) {
      if (next.type !== current.type) return false
      current = next
      showLanguage(next.attrs.language ?? '')
      return true
    },
    stopEvent: (event) => bar.contains(event.target as Node),
    ignoreMutation: (mutation) => bar.contains(mutation.target),
  }
}
