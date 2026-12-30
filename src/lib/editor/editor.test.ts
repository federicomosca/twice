import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Editor } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'
import { Window } from 'happy-dom'
import {
  clearFormatting,
  cycleCheckbox,
  deleteLine,
  escapeCharacter,
  FenceOnThirdBacktick,
  HeadingFold,
  itemToTask,
  LineClipboard,
  moveBlock,
  TaskInListItem,
  wrapSelection,
} from './editingExtensions.ts'
import { entityNames } from './entityLink.ts'
import { markdownExtensions, noteMarkdown } from './markdownExtensions.ts'

const window = new Window()
for (const key of ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'MutationObserver', 'getComputedStyle', 'DOMParser', 'requestAnimationFrame', 'cancelAnimationFrame'] as const) {
  Object.defineProperty(globalThis, key, {
    value: key === 'window' ? window : (window as never)[key],
    configurable: true,
  })
}

function open(markdown: string): Editor {
  return new Editor({
    element: document.createElement('div'),
    extensions: [
      ...markdownExtensions(),
      TaskInListItem,
      FenceOnThirdBacktick,
      HeadingFold,
      LineClipboard,
    ],
    content: markdown,
    contentType: 'markdown',
  })
}

const read = noteMarkdown

/** Type as a keyboard would, so that the typing rules run. */
function type(editor: Editor, text: string) {
  const { view } = editor
  for (const char of text) {
    const { from, to } = view.state.selection
    const insert = () => view.state.tr.insertText(char, from, to)
    const escaped = escapeCharacter(view.state, from, to, char)
    if (escaped) view.dispatch(escaped)
    else if (!view.someProp('handleTextInput', (f) => f(view, from, to, char, insert))) {
      view.dispatch(insert())
    }
  }
}

/** Select the first occurrence of `text`, or put the caret after it. */
function select(editor: Editor, text: string, caretOnly = false) {
  let at = -1
  editor.state.doc.descendants((node, pos) => {
    const i = node.text?.indexOf(text) ?? -1
    if (at < 0 && i >= 0) at = pos + i
  })
  assert.ok(at >= 0, `"${text}" not found`)
  editor.commands.setTextSelection(
    caretOnly ? at + text.length : { from: at, to: at + text.length },
  )
}

/** Notes must come back exactly as they were stored. */
const UNCHANGED = [
  'a **b** *c* ~~d~~ `e` [f](https://x.it) [g](twice://item/abc-1)',
  '# Title\n\nline1\nline2\n\n\n\nafter a gap',
  '- a\n  - b\n    - c\n- d',
  '- [ ] todo\n- [x] done\n  - [ ] sub',
  '```csharp\n// c\n# not a title\n\n\nvar x = 1;\n```',
  '```\nno language\n```',
  '> quote\n\n---',
  'see [[Wiki Page]] and ![[img.png]] #tag',
  '<div>raw</div>\n\nList<string> a < b && c > d',
  'C:\\Users\\me\\file_name.txt 2*3*4 a_b_c [ref] 100% #1',
  '![alt](https://x/y.png)',
]

test('stored notes survive a round trip through the editor', () => {
  for (const markdown of UNCHANGED) {
    assert.equal(read(open(markdown)), markdown)
  }
})

test('nested numbered lists written by the old editor stay nested', () => {
  assert.equal(read(open('1. a\n  1. b\n2. c')), '1. a\n   1. b\n2. c')
})

test('empty lines at the end are not stored', () => {
  const editor = open('a')
  editor.commands.focus('end')
  for (let i = 0; i < 4; i++) editor.commands.splitBlock()
  assert.equal(read(editor), 'a')
})

test('literal markdown characters stay literal', () => {
  const editor = open('')
  editor.commands.insertContent({ type: 'text', text: 'not **bold**' })
  const again = open(read(editor))
  assert.equal(again.getText(), 'not **bold**')
})

test('list, checkbox, heading and code are made by typing', () => {
  const cases: Array<[string, string]> = [
    ['1. uno', '1. uno'],
    ['- uno', '- uno'],
    ['[ ] uno', '- [ ] uno'],
    ['- [ ] uno', '- [ ] uno'],
    ['## uno', '## uno'],
    ['**uno** ', '**uno**'],
    ['```uno', '```\nuno\n```'],
  ]
  for (const [typed, stored] of cases) {
    const editor = open('')
    type(editor, typed)
    assert.equal(read(editor).trim(), stored, typed)
  }
})

test('three backticks open a code block at once', () => {
  const editor = open('')
  type(editor, '```var')
  assert.equal(read(editor), '```\nvar\n```')
})

test('a backslash writes the sign, and it stays written after reopening', () => {
  const cases = [
    '\\*ciao*',
    '\\**ciao**',
    '\\`code`',
    '\\- not a list',
    '\\# not a title',
    '\\> not a quote',
    '1\\. not a list',
    '\\[ ] not a box',
  ]
  for (const typed of cases) {
    const editor = open('')
    type(editor, typed)
    assert.equal(editor.state.doc.childCount, 1, typed)
    assert.equal(editor.state.doc.firstChild!.type.name, 'paragraph', typed)
    const stored = read(editor)
    const again = open(stored)
    assert.equal(again.state.doc.firstChild!.type.name, 'paragraph', typed)
    assert.equal(again.getText(), typed.replace('\\', ''), stored)
  }
})

test('backslashes in paths are left alone', () => {
  const editor = open('')
  type(editor, 'C:\\Users\\me\\.claude \\\\server\\share')
  assert.equal(editor.getText(), 'C:\\Users\\me\\.claude \\\\server\\share')
  assert.equal(open(read(editor)).getText(), editor.getText())
})

test('brackets surround a selection and can be stacked', () => {
  const editor = open('one two three')
  select(editor, 'two')
  for (const key of ['(', '[']) {
    editor.view.dispatch(wrapSelection(editor.state, key)!)
  }
  assert.equal(editor.getText(), 'one ([two]) three')
})

test('a backtick over a selection makes it code', () => {
  const editor = open('one two')
  select(editor, 'two')
  editor.view.dispatch(wrapSelection(editor.state, '`')!)
  assert.equal(read(editor), 'one `two`')
})

test('typing with no selection is left alone', () => {
  assert.equal(wrapSelection(open('a').state, '('), null)
})

test('a checkbox goes on the current item only', () => {
  const editor = open('- a\n- b\n- c')
  select(editor, 'b', true)
  const tr = editor.state.tr
  assert.ok(itemToTask(tr))
  editor.view.dispatch(tr)
  assert.equal(read(editor), '- a\n\n- [ ] b\n\n- c')
  assert.equal(editor.state.selection.$from.parent.textContent, 'b')
})

test('delete line takes one line, item or block', () => {
  const cases: Array<[string, string, string]> = [
    ['one\n\ntwo\n\nthree', 'two', 'one\n\nthree'],
    ['- a\n- b\n- c', 'b', '- a\n- c'],
    ['- [ ] a\n- [ ] b', 'a', '- [ ] b'],
    ['- a\n  - b\n  - c\n- d', 'a', '- b\n- c\n- d'],
    ['- a\n  - b\n- d', 'b', '- a\n- d'],
    ['line1\nline2\nline3', 'line2', 'line1\nline3'],
    ['```\nx\ny\nz\n```', 'z', '```\nx\ny\n```'],
    ['text\n\n- only', 'only', 'text'],
    ['alone', 'alone', ''],
  ]
  for (const [before, at, after] of cases) {
    const editor = open(before)
    select(editor, at, true)
    editor.view.dispatch(deleteLine(editor.state))
    assert.equal(read(editor), after, JSON.stringify(before))
  }
})

/** Press Ctrl+C or Ctrl+X: what is in the clipboard after, or null when it was not touched. */
function press(editor: Editor, type: 'copy' | 'cut'): Map<string, string> | null {
  const data = new Map<string, string>()
  const event = Object.assign(new window.Event(type, { bubbles: true, cancelable: true }), {
    clipboardData: {
      clearData: () => data.clear(),
      setData: (kind: string, text: string) => void data.set(kind, text),
    },
  })
  editor.view.dom.dispatchEvent(event as never)
  // The browser writes `data` only when the event was prevented.
  assert.equal(event.defaultPrevented, data.size > 0)
  return data.size ? data : null
}

test('with nothing selected, copy and cut take the line', () => {
  // The note, where the caret is, the line taken, the note after a cut.
  const cases: Array<[string, string, string, string]> = [
    ['one\n\ntwo\n\nthree', 'tw', 'two', 'one\n\nthree'],
    ['- a\n- **b** c\n- d', 'b', 'b c', '- a\n- d'],
    ['- a\n  - b\n- d', 'a', 'a', '- b\n- d'],
    ['line1\nline2\nline3', 'line1', 'line1', 'line2\nline3'],
    ['line1\nline2\nline3', 'line2', 'line2', 'line1\nline3'],
    ['line1\nline2\nline3', 'lin', 'line1', 'line2\nline3'],
    ['```\nx\ny\nz\n```', 'z', 'z', '```\nx\ny\n```'],
    ['alone', 'alone', 'alone', ''],
  ]
  for (const [before, at, line, after] of cases) {
    const editor = open(before)
    select(editor, at, true)
    const caret = editor.state.selection.from
    assert.equal(press(editor, 'copy')?.get('text/plain'), line, JSON.stringify(before))
    assert.equal(read(editor), before)
    assert.equal(editor.state.selection.from, caret)
    assert.equal(press(editor, 'cut')?.get('text/plain'), line, JSON.stringify(before))
    assert.equal(read(editor), after, JSON.stringify(before))
    editor.commands.undo()
    assert.equal(read(editor), before)
  }
})

test('a line that was cut goes back as it was, with its checkbox and its styles', () => {
  const editor = open('- [x] a **bold** line\n- [ ] b\n\nend')
  select(editor, 'bold', true)
  const html = press(editor, 'cut')!.get('text/html')!
  assert.equal(read(editor), '- [ ] b\n\nend')
  select(editor, 'end', true)
  editor.commands.splitBlock()
  editor.view.pasteHTML(html, new window.Event('paste') as never)
  assert.equal(read(editor), '- [ ] b\n\nend\n\n- [x] a **bold** line')
})

test('an empty line can be cut, and the clipboard keeps what it had', () => {
  const editor = open('one\n\ntwo')
  select(editor, 'one', true)
  editor.commands.splitBlock()
  assert.equal(editor.state.doc.childCount, 3)
  assert.equal(press(editor, 'copy'), null)
  assert.equal(editor.state.doc.childCount, 3)
  assert.equal(press(editor, 'cut'), null)
  assert.equal(editor.state.doc.childCount, 2)
})

test('with a selection, copy and cut take only that', () => {
  const editor = open('one two three')
  select(editor, 'two')
  assert.equal(press(editor, 'copy')?.get('text/plain'), 'two')
  assert.equal(press(editor, 'cut')?.get('text/plain'), 'two')
  assert.equal(editor.state.doc.textContent, 'one  three')
})

test('a note that cannot be edited is copied, not cut', () => {
  const editor = open('one\n\ntwo')
  select(editor, 'two', true)
  editor.setEditable(false)
  assert.equal(press(editor, 'copy')?.get('text/plain'), 'two')
  press(editor, 'cut')
  assert.equal(read(editor), 'one\n\ntwo')
})

test('clear formatting leaves plain text', () => {
  for (const before of ['## **big** title', '- [ ] *big* title', '> [big](https://x.it) title']) {
    const editor = open(before)
    select(editor, 'title', true)
    clearFormatting(editor)
    assert.equal(read(editor), 'big title', before)
    assert.equal(editor.state.selection.empty, true)
  }
})

test('links to elements of the app are kept, and follow a rename', () => {
  const stored = 'see [Fix \\[urgent\\]](twice://item/ab-1) and [Acme](twice://account/9)'
  const editor = open(stored)
  assert.equal(editor.state.doc.firstChild!.child(1).type.name, 'entityLink')
  assert.equal(read(editor), stored)

  const before = entityNames.lookup
  entityNames.lookup = (kind) => (kind === 'account' ? 'Acme spa' : null)
  assert.equal(
    read(editor),
    'see [Fix \\[urgent\\]](twice://item/ab-1) and [Acme spa](twice://account/9)',
  )
  entityNames.lookup = before
})

test('the checkbox key adds, ticks, then removes the box', () => {
  const cases: Array<[string, string[]]> = [
    ['word', ['- [ ] word', '- [x] word', 'word']],
    ['- a\n- word', ['- a\n\n- [ ] word', '- a\n\n- [x] word', '- a\n\nword']],
    ['- a\n  - word', ['- a\n\n  - [ ] word', '- a\n\n  - [x] word', '- a\n  - word']],
  ]
  for (const [before, steps] of cases) {
    const editor = open(before)
    select(editor, 'word', true)
    const seen = steps.map(() => {
      cycleCheckbox(editor)
      return read(editor)
    })
    assert.equal(seen.at(-1), steps.at(-1), before)
    assert.match(seen[0], /\[ \] word/, before)
    assert.match(seen[1], /\[x\] word/, before)
  }
})

test('list items and blocks move up and down', () => {
  const editor = open('- a\n- b')
  select(editor, 'b', true)
  editor.view.dispatch(moveBlock(editor.state, 'up')!)
  assert.equal(read(editor), '- b\n- a')
  editor.view.dispatch(moveBlock(editor.state, 'down')!)
  assert.equal(read(editor), '- a\n- b')

  const blocks = open('first\n\nsecond')
  blocks.view.dispatch(
    blocks.state.tr.setSelection(TextSelection.create(blocks.state.doc, 2)),
  )
  assert.equal(moveBlock(blocks.state, 'up'), null)
  blocks.view.dispatch(moveBlock(blocks.state, 'down')!)
  assert.equal(read(blocks), 'second\n\nfirst')
})

test('an image alone in its line is part of the text', () => {
  const image = '![a](https://example.com/a.png)'
  for (const markdown of [image, `text\n\n${image}`, `- ${image}`, `> ${image}`, `# ${image}`, `- [ ] ${image}`]) {
    const editor = open(markdown)
    // Throws when a node is where it cannot be.
    editor.state.doc.check()
    assert.equal(read(editor), markdown)
    editor.commands.focus('end')
    type(editor, 'b')
    assert.equal(read(editor), `${markdown}b`)
  }
})
