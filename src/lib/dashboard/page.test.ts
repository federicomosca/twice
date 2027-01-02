/** The page of the team, run as a browser would with files from several people. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mock, test } from 'node:test'
import { Window } from 'happy-dom'
import { dashboardDataFile, type DashboardData, type DashboardItem, type DashboardTopic } from './data.ts'
import { noteTree } from './notes.ts'
import { renderDashboardPage } from './page.ts'

const html = await renderDashboardPage(['twice-dashboard-1a2b3c4d.js'])
const body = /<body>([\s\S]*?)<script/.exec(html)![1]!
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
function openPage(files: (string | null | undefined)[], hash = '') {
  const window = new Window()
  const { document } = window
  document.body.innerHTML = body
  const nodes = files.map(() => {
    const node = document.createElement('script')
    node.setAttribute('src', 'x.js')
    return node
  })
  let current: unknown = null
  let reloads = 0
  const location = { hash, reload: () => reloads++, replace: (next: string) => (location.hash = next) }
  let everyFewSeconds = () => {}
  let prints = 0
  Object.defineProperty(document, 'currentScript', { get: () => current })
  const run = (code: string) =>
    new Function('window', 'document', 'navigator', 'location', 'setInterval', 'print', 'scrollTo', 'twiceDashboard', code)(
      window, document, window.navigator, location, (run: () => void) => (everyFewSeconds = run), () => prints++, () => {}, (data: unknown) => (window as never as { twiceDashboard: (d: unknown) => void }).twiceDashboard(data),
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
  /** A view of the menu, or a filter, by what is written on it. */
  const press = (selector: string, text: string) =>
    ([...query(selector)].find((b) => b.textContent!.includes(text)) as unknown as HTMLElement).click()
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
  return { window, document, location, all, click, press, choose, boxes, pick, print, prints: () => prints, event, reloads: () => reloads, tick: () => everyFewSeconds() }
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

test('each person has a card, by name, with the Items by status', () => {
  const page = openPage([
    dashboardDataFile(person('Damiano', [item('Later', { status: 'suspended' }), item('Now', { status: 'in_progress' })])),
    dashboardDataFile(person('Ada', [item('Ship')])),
  ])
  assert.deepEqual(page.all('.person h2'), ['Ada', 'Damiano'])
  assert.deepEqual(page.all('.person:last-child .text'), ['NowPortal', 'LaterPortal'])
  assert.deepEqual(page.all('.person:last-child .counts > span'), ['In progress 1', 'Suspended 1'])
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
  // Each with its Items below; then those without a Topic.
  assert.deepEqual(page.all('main .row .title'), ['Orders', 'Ship', 'Empty', 'Out', 'Loose'])
  assert.deepEqual(page.all('main .is-topic .title'), ['Orders', 'Empty', 'Out'])
  assert.deepEqual(page.all('main .loose'), ['Quick Items'])
  assert.deepEqual(page.all('main .loose-items .text'), ['LoosePortal › Hidden one'])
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
    assert.deepEqual(page.all('main .text'), ['ShipPortal › T'])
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

const day = (fromToday: number) => {
  const date = new Date()
  date.setDate(date.getDate() + fromToday)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

test('Current status shows everyone or one person, also after the page reloads', () => {
  const files = [
    dashboardDataFile(person('Ada', [item('Ship')])), dashboardDataFile(person('Bob', [item('Call')])),
    // Another vault of the same person.
    dashboardDataFile(person('Bob', [item('Home')])),
  ]
  const page = openPage(files)
  assert.deepEqual(page.all('.filter'), ['Everyone', 'AAda', 'BBob'])
  page.press('.filter', 'Bob')
  assert.deepEqual(page.all('main .title'), ['Call', 'Home'])
  assert.deepEqual(page.all('.filter[aria-pressed="true"]'), ['BBob'])
  assert.deepEqual(openPage(files, page.location.hash).all('main .title'), ['Call', 'Home'])
  // Who left is no longer a choice: everyone is shown.
  assert.deepEqual(openPage(files.slice(0, 1), page.location.hash).all('main .title'), ['Ship'])
  assert.deepEqual(openPage(files.slice(0, 1)).all('.filter'), [])
  page.press('.filter', 'Everyone')
  assert.equal(page.all('main .title').length, 3)
})

test('HOT shows the work of the HOT projects, by project, and filters it by status', () => {
  const files = [
    dashboardDataFile(person('Ada', [
      item('Ship', { hot: true, topic: 'Orders', inTopic: 0 }), item('Test', { hot: true, topic: 'Orders', inTopic: 0, status: 'done' }), item('Cold', { project: 'Other' }),
    ], { topics: [topic('Orders', { hot: true }), topic('Empty', { hot: true, status: null })] })),
    dashboardDataFile(person('Bob', [item('Call', { hot: true }), item('Move', { hot: true, project: 'Attic', status: 'suspended' })])),
    // Written by an older Twice.
    dashboardDataFile(person('Eve', [item('Old')])),
  ]
  const page = openPage(files)
  page.press('.view', 'HOT')
  assert.deepEqual(page.all('h1'), ['HOT'])
  assert.deepEqual(page.all('.card h2'), ['Attic', 'Portal'])
  assert.deepEqual(page.all('main .title'), ['Move', 'Orders', 'Ship', 'Test', 'Empty', 'Call'])
  assert.deepEqual(page.all('.filter'), ['All4', 'In progress0', 'To do2', 'Suspended1', 'Done1'])
  // The Topic stays, to say where the Item belongs.
  page.press('.filter', 'Done')
  assert.deepEqual(page.all('main .title'), ['Orders', 'Test'])
  assert.deepEqual(openPage(files, page.location.hash).all('main .title'), ['Orders', 'Test'])
  page.press('.filter', 'In progress')
  assert.deepEqual(page.all('main .empty'), ['Nothing with this status'])
  const cold = openPage(files.slice(2), '#view=hot')
  assert.deepEqual(cold.all('main .empty'), ['No HOT project'])
})

test('Due dates lists what is not done by day; only what is open can be late', () => {
  const page = openPage([
    dashboardDataFile(person('Ada', [
      item('Late', { due: day(-3) }), item('Paused', { due: day(-9), status: 'suspended' }), item('Done', { due: day(-3), status: 'done' }),
      item('Undated'), item('Odd', { due: 'soon' }),
      // With the date of their Topic: the open one is in its line.
      item('Inside', { topic: 'Orders', inTopic: 0, due: day(5) }), item('Waiting', { topic: 'Orders', inTopic: 0, due: day(5), status: 'suspended' }),
    ], { topics: [topic('Orders', { due: day(5) })] })),
    dashboardDataFile(person('Bob', [item('Now', { due: day(0) }), item('Far', { due: day(8) }), item('Week', { due: day(7) })])),
  ], '#view=due')
  assert.deepEqual(page.all('h1'), ['Due dates'])
  const seen = Object.fromEntries([...page.document.querySelectorAll('.card')].map((card) =>
    [card.querySelector('h2')!.textContent, [...card.querySelectorAll('.title')].map((n) => n.textContent)]))
  assert.deepEqual(seen, {
    Late1: ['Late'], Today1: ['Now'], 'Next 7 days3': ['Orders', 'Waiting', 'Week'], Later1: ['Far'], 'Suspended, with a past date1': ['Paused'],
  })
  assert.match(page.all('.late .day')[0]!, /3 days late$/)
  assert.match(page.all('.paused .day')[0]!, /9 days ago$/)
  assert.ok(page.all('.week .is-topic')[0]!.includes('1 open Item'))
  assert.deepEqual(page.all('main .late-mark'), ['!'])
  assert.deepEqual(page.all('.badge'), ['1'])
})

test('a file that is newer or broken is named in every view', () => {
  const files = [dashboardDataFile(person('Eve', [item('Unknown')], { format: 2 })), null]
  for (const view of ['hot', 'due']) {
    const notices = openPage(files, `#view=${view}`).all('.notice')
    assert.equal(notices.length, 2)
    assert.match(notices[1]!, /^Eve: .*newer version/)
  }
})
