/** The page of the team, run as a browser would with files from several people. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mock, test } from 'node:test'
import { Window } from 'happy-dom'
import { dashboardDataFile, type DashboardData, type DashboardItem, type DashboardTopic } from './data.ts'
import { noteTree } from './notes.ts'
import { renderDashboardPage } from './page.ts'

const html = await renderDashboardPage(['twice-dashboard-1a2b3c4d.js'])
const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!

const item = (title: string, more: Partial<DashboardItem> = {}): DashboardItem => ({
  title, project: 'Portal', topic: null, inTopic: null, status: 'todo', awaitingRelease: false, priority: 'Normal', highPriority: false,
  type: null, stage: null, start: null, due: null, end: null, updated: null, related: [], urls: [], ...more,
})

const topic = (title: string, more: Partial<DashboardTopic> = {}): DashboardTopic => ({
  title, project: 'Portal', status: 'todo', awaitingRelease: false, priority: null, highPriority: false,
  type: null, stage: null, start: null, due: null, end: null, updated: null, urls: [], ...more,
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
  let reloads = 0
  let everyFewSeconds = () => {}
  let prints = 0
  Object.defineProperty(document, 'currentScript', { get: () => current })
  const run = (code: string) =>
    new Function('window', 'document', 'navigator', 'location', 'setInterval', 'print', 'twiceDashboard', code)(
      window, document, window.navigator, { reload: () => reloads++ }, (run: () => void) => (everyFewSeconds = run), () => prints++, (data: unknown) => (window as never as { twiceDashboard: (d: unknown) => void }).twiceDashboard(data),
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
  const event = (name: string) => window.dispatchEvent(new window.Event(name))
  /** Export PDF, then the boxes by what is written beside them. */
  const choose = () => (query('.pdf')[0] as unknown as HTMLElement).click()
  const boxes = () => Object.fromEntries([...query('dialog .pick')].map((label) => {
    const input = label.querySelector('input')!
    return [label.textContent, input.indeterminate ? '-' : input.checked]
  }))
  const pick = (text: string) => ([...query('dialog .pick')].find((l) => l.textContent === text)!.querySelector('input') as unknown as HTMLElement).click()
  const print = () => {
    ;(query('dialog .main')[0] as unknown as HTMLElement).click()
    event('beforeprint')
  }
  return { window, document, all, click, choose, boxes, pick, print, prints: () => prints, event, reloads: () => reloads, tick: () => everyFewSeconds() }
}

test('the policy allows the script of the page and the files beside it, nothing else', () => {
  const hash = createHash('sha256').update(script).digest('base64')
  assert.ok(html.includes(`default-src 'none'; style-src 'unsafe-inline'; script-src 'self' 'sha256-${hash}'`))
  assert.ok(html.includes('<script src="twice-dashboard-1a2b3c4d.js" charset="utf-8"></script>'))
  assert.ok(!html.includes('\r'))
  assert.equal(html.match(/<script/g)!.length, 2)
  assert.ok(!/innerHTML|insertAdjacentHTML|eval\(/.test(script))
})

test('the page reloads every 30 seconds, but not while it is in use', (t) => {
  mock.timers.enable({ apis: ['Date'] })
  t.after(() => mock.timers.reset())
  const page = openPage([dashboardDataFile(person('Ada', [item('Ship')]))])
  const { window, document, event } = page
  let hidden = false
  let selected = ''
  Object.defineProperty(document, 'hidden', { get: () => hidden })
  document.getSelection = (() => selected) as never
  /** Whether it reloads in the next 5 seconds. */
  const reloads = () => {
    const before = page.reloads()
    mock.timers.tick(5_000)
    page.tick()
    return page.reloads() > before
  }

  mock.timers.tick(20_000)
  assert.ok(!reloads())
  assert.ok(reloads())
  page.click('Ship')
  assert.ok(!reloads())
  document.querySelector('dialog')!.close()
  assert.ok(reloads())
  event('beforeprint')
  assert.ok(!reloads())
  event('afterprint')
  selected = 'Ship'
  assert.ok(!reloads())
  selected = ''
  hidden = true
  assert.ok(!reloads())
  // Back to the tab: at once.
  hidden = false
  const before = page.reloads()
  document.dispatchEvent(new window.Event('visibilitychange'))
  assert.equal(page.reloads(), before + 1)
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
  // A handler that returns false would stop them.
  const click = { target: links[0] }
  assert.notEqual((page.document.querySelector('dialog')!.onclick as unknown as (e: unknown) => unknown)(click), false)
})

test('what is printed has every detail of every Item, and goes away after', () => {
  const page = openPage([
    dashboardDataFile(person('Ada', [
      item('Ship', {
        due: '2027-02-03', type: 'Task', notes: noteTree('## Plan\n\nwrite it'), related: [{ mode: 'related', item: 1 }],
        urls: [{ title: 'Ticket', href: 'https://example.com/1' }],
      }),
      item('Silent', { status: 'done' }),
    ])),
    dashboardDataFile(person('Damiano', [item('Test')])),
  ])
  page.click('Ship')
  page.event('beforeprint')
  page.event('beforeprint')
  assert.equal(page.all('.report').length, 1)
  assert.match(page.all('.report > .path')[0]!, /^Report of \d/)
  assert.deepEqual(page.all('.report h2'), ['Ada', 'Damiano'])
  assert.deepEqual(page.all('.report .item > h4'), ['Ship', 'Silent', 'Test'])
  const [ship, silent] = page.all('.report .item')
  for (const part of ['Portal', 'To do', 'Task', '3 Feb', 'Related toSilent', 'Ticket', 'https://example.com/1', 'Plan', 'write it']) {
    assert.ok(ship!.includes(part), part)
  }
  assert.ok(!silent!.includes('Notes'))
  assert.deepEqual(page.all('.report button, .report .notice'), [])
  page.event('afterprint')
  assert.deepEqual(page.all('.report'), [])
  assert.ok(page.document.querySelector('dialog')!.open)
})

test('Topics are listed, open with their Items, links and notes, and are in the report', () => {
  const ship = item('Ship', { topic: 'Orders', inTopic: 0 })
  const topics = [
    topic('Orders', { urls: [{ title: 'Spec', href: 'https://example.com/spec' }], notes: noteTree('the **plan**') }),
    topic('Empty', { status: null }),
    topic('Out', { status: 'done', awaitingRelease: true }),
  ]
  const page = openPage([dashboardDataFile(person('Ada', [ship, item('Loose', { topic: 'Hidden one' })], { topics }))])
  assert.deepEqual(page.all('.topics .text'), ['OrdersPortal', 'EmptyPortal', 'OutPortal'])
  const { document } = page

  page.click('Loose')
  assert.deepEqual(page.all('dialog .topic-link'), [])
  page.click('Ship')
  const link = document.querySelector('dialog .topic-link') as unknown as HTMLElement
  assert.equal(link.textContent, 'Orders')
  link.click()
  assert.deepEqual(page.all('dialog h2'), ['Orders'])
  assert.deepEqual(page.all('dialog .row'), ['Ship'])
  assert.deepEqual(page.all('dialog .urls a'), ['Spec'])
  assert.deepEqual(page.all('dialog .notes strong'), ['plan'])
  page.click('Empty')
  assert.match(page.all('dialog dl')[0]!, /StatusNo Items/)
  page.click('Out')
  assert.match(page.all('dialog dl')[0]!, /StatusTo release/)

  page.event('beforeprint')
  assert.deepEqual(page.all('.report .topics .item > h4'), ['Orders', 'Empty', 'Out'])
  for (const part of ['ItemsShip', 'https://example.com/spec', 'the plan']) assert.ok(page.all('.report .item')[0]!.includes(part), part)
})

/** Ada has a Topic with two Items, and one without; Bob an Item. */
const twoPeople = () => openPage([
  dashboardDataFile(person('Ada', [
    item('Ship', { topic: 'Orders', inTopic: 0, related: [{ mode: 'related', item: 1 }] }), item('Test', { topic: 'Orders', inTopic: 0 }), item('Loose'),
  ], { topics: [topic('Orders', { notes: noteTree('the plan') })] })),
  dashboardDataFile(person('Bob', [item('Call')])),
])

test('Export PDF asks what to put in the report: everything at first', () => {
  const page = twoPeople()
  page.choose()
  assert.equal(page.prints(), 0)
  assert.deepEqual(page.boxes(), {
    Everything: true, Ada: true, OrdersPortal: true, Ship: true, Test: true, 'Other Items': true, LoosePortal: true, Bob: true, CallPortal: true,
  })
  page.print()
  assert.equal(page.prints(), 1)
  assert.ok(!page.document.querySelector('dialog')!.open)
  assert.deepEqual(page.all('.report .item > h4'), ['Orders', 'Ship', 'Test', 'Loose', 'Call'])
})

test('a Topic takes its Items with it, and an Item can go without its Topic', () => {
  const page = twoPeople()
  page.choose()
  const state = () => ['Everything', 'Ada', 'OrdersPortal', 'Ship', 'Test'].map((name) => page.boxes()[name])
  page.pick('OrdersPortal')
  assert.deepEqual(state(), ['-', '-', false, false, false])
  page.pick('Ship')
  assert.deepEqual(state(), ['-', '-', '-', true, false])
  page.pick('OrdersPortal')
  assert.deepEqual(state(), [true, true, true, true, true])
  // Without one of its Items the Topic is still in.
  page.pick('Test')
  assert.deepEqual(state(), ['-', '-', true, true, false])
  page.pick('OrdersPortal')
  page.pick('Ship')
  page.pick('Other Items')
  page.pick('Bob')
  page.print()
  assert.deepEqual(page.all('.report h2'), ['Ada'])
  assert.deepEqual(page.all('.report .item > h4'), ['Ship'])
  // The name of its Topic stays, without its notes; nothing names what was left out.
  const text = page.all('.report')[0]!
  assert.ok(text.includes('Portal › Orders'))
  for (const out of ['the plan', 'Test', 'Loose', 'Nothing in progress']) assert.ok(!text.includes(out), out)

  // From the menu of the browser: everything.
  page.event('afterprint')
  page.event('beforeprint')
  assert.equal(page.all('.report .item').length, 5)
})

test('with nothing chosen there is no report to make; what cannot be read is still named', () => {
  const page = openPage([
    dashboardDataFile(person('Ada', [item('Ship'), item('Test')])),
    dashboardDataFile(person('Eve', [item('Unknown')], { format: 2 })),
  ])
  page.choose()
  assert.deepEqual(Object.keys(page.boxes()), ['Ada', 'ShipPortal', 'TestPortal'])
  const ok = page.document.querySelector('dialog .main') as unknown as HTMLButtonElement
  page.pick('Ada')
  assert.ok(ok.disabled)
  page.pick('ShipPortal')
  assert.ok(!ok.disabled)
  page.print()
  assert.deepEqual(page.all('.report h2'), ['Ada', 'Eve'])
  assert.ok(!page.all('.report')[0]!.includes('Test'))
})

test('the data of a colleague without Topics, or with odd ones, shows its Items', () => {
  for (const topics of [undefined, 'no', [null, 3, { status: 'x' }]]) {
    const page = openPage([dashboardDataFile(person('Ada', [item('Ship', { topic: 'T', inTopic: 1 })], { topics: topics as never }))])
    assert.deepEqual(page.all('.group .text'), ['ShipPortal › T'])
    page.click('Ship')
    assert.deepEqual(page.all('dialog .topic-link'), [])
  }
})

test('a report without the data of someone says so', () => {
  const page = openPage([dashboardDataFile(person('Ada', [item('Ship')])), null])
  page.event('beforeprint')
  assert.deepEqual(page.all('.report > .notice'), ['Incomplete report: the data of at least one person could not be read.'])
  assert.deepEqual(page.all('.report h2'), ['Ada'])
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
