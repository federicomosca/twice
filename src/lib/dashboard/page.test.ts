/** The page of the team, run as a browser would with files from several people. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { Window } from 'happy-dom'
import { dashboardDataFile, type DashboardData, type DashboardItem } from './data.ts'
import { noteTree } from './notes.ts'
import { renderDashboardPage } from './page.ts'

const html = await renderDashboardPage(['twice-dashboard-1a2b3c4d.js'])
const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!

const item = (title: string, more: Partial<DashboardItem> = {}): DashboardItem => ({
  title, project: 'Portal', topic: null, status: 'todo', awaitingRelease: false, priority: 'Normal', highPriority: false,
  type: null, stage: null, start: null, due: null, end: null, updated: null, related: [], urls: [], ...more,
})

const person = (name: string, items: DashboardItem[], more: Partial<DashboardData> = {}): DashboardData => ({
  format: 1, language: 'en', name, updated: '2027-01-01T10:00:00.000Z', items,
  statuses: { in_progress: 'In progress', todo: 'To do', suspended: 'Suspended', done: 'Done' }, ...more,
})

/** `null`: a file that does not run. `undefined`: one that is not there. */
function openPage(files: (string | null | undefined)[]) {
  const window = new Window()
  const { document } = window
  document.body.innerHTML = '<h1></h1><button class="pdf"></button><main></main><dialog></dialog>'
  const nodes = files.map(() => {
    const node = document.createElement('script')
    node.setAttribute('src', 'x.js')
    return node
  })
  let current: unknown = null
  Object.defineProperty(document, 'currentScript', { get: () => current })
  const run = (code: string) =>
    new Function('window', 'document', 'navigator', 'print', 'twiceDashboard', code)(
      window, document, window.navigator, () => {}, (data: unknown) => (window as never as { twiceDashboard: (d: unknown) => void }).twiceDashboard(data),
    )
  run(script)
  files.forEach((file, i) => {
    // Not in the page before: happy-dom would try to load it.
    Object.defineProperty(nodes[i], 'isConnected', { value: false })
    current = nodes[i]
    if (file) run(file)
    else if (file === undefined) {
      const event = new window.Event('error')
      Object.defineProperty(event, 'target', { value: nodes[i] })
      document.dispatchEvent(event)
    }
  })
  const query = document.querySelectorAll.bind(document)
  document.querySelectorAll = ((selector: string) => (selector === 'script[src]' ? nodes : query(selector))) as never
  document.dispatchEvent(new window.Event('DOMContentLoaded'))
  const all = (selector: string) => [...query(selector)].map((n) => n.textContent)
  const click = (text: string) =>
    ([...query('button.row')].find((b) => b.textContent!.includes(text)) as unknown as HTMLElement).click()
  return { document, all, click }
}

test('the policy allows the script of the page and the files beside it, nothing else', () => {
  const hash = createHash('sha256').update(script).digest('base64')
  assert.ok(html.includes(`default-src 'none'; style-src 'unsafe-inline'; script-src 'self' 'sha256-${hash}'`))
  assert.ok(html.includes('<script src="twice-dashboard-1a2b3c4d.js" charset="utf-8"></script>'))
  assert.ok(!html.includes('\r'))
  assert.equal(html.match(/<script/g)!.length, 2)
  assert.ok(!/innerHTML|insertAdjacentHTML|eval\(/.test(script))
})

test('each person has a section, by name, with the Items by status', () => {
  const page = openPage([
    dashboardDataFile(person('Damiano', [item('Later', { status: 'suspended' }), item('Now', { status: 'in_progress' })])),
    dashboardDataFile(person('Ada', [item('Ship')])),
  ])
  assert.deepEqual(page.all('.person h2'), ['Ada', 'Damiano'])
  assert.deepEqual(page.all('.person:last-child .text'), ['NowPortal', 'LaterPortal'])
  assert.deepEqual(page.all('.notice'), [])
})

test('broken, missing and newer files do not stop the others', () => {
  const good = dashboardDataFile(person('Ada', [item('Ship')]))
  const page = openPage([null, good, dashboardDataFile(person('Eve', [item('Unknown')], { format: 2 })), 'twiceDashboard(null)'])
  assert.deepEqual(page.all('.person h2'), ['Ada', 'Eve'])
  assert.match(page.all('.person:last-child')[0]!, /newer version/)
  assert.ok(!page.all('.person:last-child')[0]!.includes('Unknown'))
  assert.equal(page.all('.notice').length, 1)
  // Someone who left is not an error.
  assert.deepEqual(openPage([good, undefined]).all('.notice'), [])
})

test('data of the wrong kind shows as little as it can', () => {
  const odd = { format: 1, name: { a: 1 }, updated: 5, statuses: null, items: [null, 3, { status: 'x' }, { status: 'todo', title: ['a'], related: 'no', notes: [null, { type: 'script', content: [{ type: 'text', text: 'x' }] }] }] }
  const page = openPage([`twiceDashboard(${JSON.stringify(odd)})`])
  assert.deepEqual(page.all('.person h2'), ['?'])
  page.click('')
  assert.deepEqual(page.all('dialog .notes'), [])
})

test('web links open in a new tab, by title or address; anything else is left out', () => {
  const urls = [{ title: '<b>Ticket</b>', href: 'https://example.com/1' }, { title: '', href: 'http://example.com/2' }, { title: 'bad', href: 'javascript:alert(1)' }]
  const page = openPage([dashboardDataFile(person('Ada', [item('Ship', { urls })]))])
  page.click('Ship')
  const links = [...page.document.querySelectorAll('dialog .urls a')]
  assert.deepEqual(links.map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')]), [
    ['<b>Ticket</b>', 'https://example.com/1', '_blank', 'noopener noreferrer'],
    ['http://example.com/2', 'http://example.com/2', '_blank', 'noopener noreferrer'],
  ])
})

test('an Item opens in the panel: text stays text, links are only to the web', () => {
  const hostile = '<img src=x onerror=alert(1)>'
  const notes = [
    ...noteTree(`## Plan\n\n- [x] done\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n**bold** ${hostile}`),
    { type: 'paragraph', content: [{ type: 'text', text: 'click', href: 'javascript:alert(1)' }, { type: 'text', text: 'site', href: 'https://example.com' }] },
  ]
  const page = openPage([
    dashboardDataFile(person(hostile, [
      item(hostile, { due: '2027-02-03', notes, related: [{ mode: 'depends_on', item: 1 }, { mode: 'related', item: 9 }] }),
      item('Other', { priority: null }),
    ])),
  ])
  page.click(hostile)
  const { document } = page
  assert.ok(document.querySelector('dialog')!.open)
  assert.equal(document.querySelectorAll('img, main script, dialog script').length, 0)
  assert.deepEqual(page.all('dialog a'), ['site'])
  assert.deepEqual(page.all('dialog h5'), ['Plan'])
  assert.equal(document.querySelectorAll('dialog table td').length, 2)
  assert.match(page.all('dialog dl')[0]!, /Due3 Feb/)
  assert.deepEqual(page.all('dialog .row'), ['Other'])
  page.click('Other')
  assert.deepEqual(page.all('dialog h2'), ['Other'])
  assert.deepEqual(page.all('dialog .notes'), [])
  assert.ok(!page.all('dialog dl')[0]!.includes('Priority'))
})
