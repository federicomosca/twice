/**
 * The script of the team page (see `page.ts`). It runs in the browser of who
 * opens the page, without Twice. What the files say comes from other people: it
 * is only ever shown as text, never as HTML.
 */
(() => {
  /** The newest data this page can read: `DATA_FORMAT` in `data.ts`. */
  const FORMAT = 1
  const REFRESH_MS = 30_000
  const STATUSES = ['in_progress', 'todo', 'suspended', 'done']
  const COLORS = ['#2a7d73', '#3d6ea8', '#8b5a9e', '#a8552a', '#b03a5b', '#5c6b7a']
  const TEXTS = {
    it: {
      title: 'Situazione attuale', page: 'Dashboard del team', pdf: 'Esporta PDF', report: 'Report del',
      incomplete: 'Report incompleto: i dati di almeno una persona non erano leggibili.',
      updated: 'Aggiornato', empty: 'Niente in corso', none: 'Niente da mostrare', lastDays: 'ultimi 7 giorni',
      newer: 'Questa parte arriva da una versione più recente di TWICE. Per vederla, aggiorna TWICE e riapri la pagina.',
      broken: 'I dati di qualcuno non si leggono ancora: forse si stanno sincronizzando. Ricarica la pagina tra poco.',
      high: 'Priorità alta', status: 'Stato', priority: 'Priorità', type: 'Tipo', stage: 'Stage', owner: 'Di',
      start: 'Inizio', due: 'Scadenza', end: 'Fine', changed: 'Ultima modifica', notes: 'Note', close: 'Chiudi',
      topics: 'Topic', toRelease: 'Da rilasciare', noItems: 'Senza Item', items: 'Item',
      choose: 'Cosa inserire nel report', all: 'Tutto', otherItems: 'Altri Item', cancel: 'Annulla', print: 'Crea il PDF',
      related: 'Collegato a', depends_on: 'Dipende da', blocks: 'Blocca',
      topic: 'Topic', item: 'Item', quickItems: 'Item sparsi', views: 'Viste', hot: 'In evidenza', due_dates: 'Scadenze',
      everyone: 'Tutti', byPerson: 'Filtra per persona', everyStatus: 'Tutti', byStatus: 'Filtra per stato',
      statuses: { in_progress: 'In corso', todo: 'Da fare', suspended: 'Sospeso', done: 'Fatto' },
      noHot: 'Nessun progetto in evidenza', noStatus: 'Niente con questo stato', noDue: 'Nessuna scadenza',
      late: 'In ritardo', today: 'Oggi', week: 'Prossimi 7 giorni', later: 'Più avanti', paused: 'Sospesi con data passata',
      daysLate: (days) => (days === 1 ? '1 giorno di ritardo' : `${days} giorni di ritardo`),
      openItems: (count) => (count === 1 ? '1 Item aperto' : `${count} Item aperti`),
    },
    en: {
      title: 'Current status', page: 'Team dashboard', pdf: 'Export PDF', report: 'Report of',
      incomplete: 'Incomplete report: the data of at least one person could not be read.',
      updated: 'Updated', empty: 'Nothing in progress', none: 'Nothing to show', lastDays: 'last 7 days',
      newer: 'This part comes from a newer version of TWICE. To see it, update TWICE and open the page again.',
      broken: 'The data of someone cannot be read yet: it may still be syncing. Reload the page in a while.',
      high: 'High priority', status: 'Status', priority: 'Priority', type: 'Type', stage: 'Stage', owner: 'Owner',
      start: 'Start', due: 'Due', end: 'End', changed: 'Last change', notes: 'Notes', close: 'Close',
      topics: 'Topics', toRelease: 'To release', noItems: 'No Items', items: 'Items',
      choose: 'What to put in the report', all: 'Everything', otherItems: 'Other Items', cancel: 'Cancel', print: 'Make the PDF',
      related: 'Related to', depends_on: 'Depends on', blocks: 'Blocks',
      topic: 'Topic', item: 'Item', quickItems: 'Quick Items', views: 'Views', hot: 'HOT', due_dates: 'Due dates',
      everyone: 'Everyone', byPerson: 'Filter by person', everyStatus: 'All', byStatus: 'Filter by status',
      statuses: { in_progress: 'In progress', todo: 'To do', suspended: 'Suspended', done: 'Done' },
      noHot: 'No HOT project', noStatus: 'Nothing with this status', noDue: 'Nothing due',
      late: 'Late', today: 'Today', week: 'Next 7 days', later: 'Later', paused: 'Suspended, with a past date',
      daysLate: (days) => (days === 1 ? '1 day late' : `${days} days late`),
      openItems: (count) => (count === 1 ? '1 open Item' : `${count} open Items`),
    },
  }

  /* ---------- Reading the files ---------- */

  const text = (value) => (typeof value === 'string' ? value : '')
  const list = (value) => (Array.isArray(value) ? value : [])

  /** What each file said, by its script. */
  const said = new Map()
  const missing = new Set()
  window.twiceDashboard = (data) => {
    const script = document.currentScript
    if (script && !said.has(script)) said.set(script, data)
  }
  // Someone who left: the page is written again without them later.
  document.addEventListener('error', (event) => missing.add(event.target), true)

  /* ---------- Building the page ---------- */

  function el(tag, className, ...children) {
    const node = document.createElement(tag)
    if (className) node.className = className
    node.append(...children.filter((child) => child !== null && child !== ''))
    return node
  }

  function svg(className, viewBox, shapes) {
    const make = (tag, attributes) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
      return node
    }
    const root = make('svg', { class: className, viewBox })
    root.append(...shapes.map(([tag, attributes]) => make(tag, attributes)))
    return root
  }

  function dot(item) {
    const icon = svg(
      `dot ${item.status === 'done' && item.awaitingRelease === true ? 'awaiting' : item.status}`,
      '0 0 16 16',
      [['circle', { cx: 8, cy: 8, r: 4.55 }]],
    )
    icon.setAttribute('aria-hidden', 'true')
    return icon
  }

  /** Without Items it is grey, as when it is done. */
  function topicMark(topic) {
    const icon = svg(
      `dot topic ${topic.status === 'done' && topic.awaitingRelease === true ? 'awaiting' : topic.status ?? 'done'}`,
      '0 0 24 24',
      [
        ['path', { d: 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z' }],
        ['path', { d: 'M7.5 8.8h9M7.5 12.4h5.5' }],
      ],
    )
    icon.setAttribute('aria-hidden', 'true')
    return icon
  }

  function highMark(t) {
    // Three lines, as `IconPriority` in Twice at the highest level.
    const icon = svg('high', '0 0 18 18', [1, 2, 3].map((line) =>
      ['rect', { x: 2, y: 18 - line * 5.2, width: 14, height: 3.4, rx: 1.5 }]))
    icon.setAttribute('role', 'img')
    icon.setAttribute('aria-label', t.high)
    return icon
  }

  /** `value` is a day, or an instant when `withTime`. */
  function when(language, value, withTime = false) {
    const date = new Date(withTime ? text(value) : `${text(value)}T00:00`)
    if (Number.isNaN(date.getTime())) return ''
    const sameYear = date.getFullYear() === new Date().getFullYear()
    const day = date.toLocaleDateString(language === 'it' ? 'it' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      ...(sameYear ? {} : { year: 'numeric' }),
    })
    if (!withTime) return day
    return `${day}, ${date.toLocaleTimeString('it', { hour: '2-digit', minute: '2-digit' })}`
  }

  const place = (item) => [text(item.project), text(item.topic)].filter(Boolean).join(' › ')

  const isOpen = (work) => work.status === 'todo' || work.status === 'in_progress'

  /** From today to a day `YYYY-MM-DD`; NaN when it is not one. */
  function daysTo(day) {
    const today = new Date()
    return Math.round((Date.parse(text(day)) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86_400_000)
  }

  const isLate = (work) => isOpen(work) && daysTo(work.due) < 0

  /** The icon of a Topic or an Item, with a “!” when it is late. */
  function mark(person, work) {
    const late = isLate(work) ? el('b', 'late-mark', '!') : null
    if (late) late.title = person.t.late
    return el('span', 'mark', person.topics.includes(work) ? topicMark(work) : dot(work), late)
  }

  const kind = (person, work) =>
    person.topics.includes(work) ? el('b', 'kind of-topic', person.t.topic) : el('b', 'kind', person.t.item)

  /** The Topic of an Item, when it is shown too. */
  const topicOf = (person, item) => {
    // A position in the list as it was sent, before anything was left out.
    const topic = list(person.data.topics)[item.inTopic]
    return person.topics.includes(topic) ? topic : null
  }

  /** A Topic or an Item in a list, to open. */
  function line(person, work, ...parts) {
    const button = el('button', person.topics.includes(work) ? 'row is-topic' : 'row', ...parts)
    button.type = 'button'
    button.onclick = () => openPanel(person, work)
    return button
  }

  /** `details` are written below the title, those there are. */
  const titled = (person, work, details) => {
    const shown = details.map(text).filter(Boolean).join(' · ')
    return el(
      'span', 'text', person.topics.includes(work) ? kind(person, work) : null, el('span', 'title', text(work.title)),
      work.highPriority === true ? highMark(person.t) : null, shown ? el('small', '', shown) : null,
    )
  }

  function avatar(person) {
    const icon = el('i', 'avatar', [...person.name][0].toUpperCase())
    icon.style.background = person.color
    icon.setAttribute('aria-hidden', 'true')
    return icon
  }

  /** The card of a person, still without their work. */
  function card(person) {
    const { t, language, name, data } = person
    const updated = when(language, data.updated, true)
    const root = el(
      'section', 'card person',
      el('header', '', avatar(person), el('h2', '', name), updated ? el('span', '', `${t.updated} ${updated}`) : null),
      person.newer ? el('p', 'empty', t.newer) : null,
    )
    root.lang = language
    return root
  }

  /* ---------- The views ---------- */

  /** What is looked at. It is kept in the address, as the page reloads by itself. */
  const chosenView = new URLSearchParams(location.hash.slice(1))

  const order = (work) => STATUSES.indexOf(work.status ?? 'done')

  /** The Topics that `fits`, each with its Items, and every other Item by itself. */
  function groupsOf(person, fits = () => true) {
    const items = person.items.filter(fits)
    return [
      ...person.topics.filter(fits).map((topic) => ({ person, topic, items: items.filter((item) => topicOf(person, item) === topic) })),
      ...items.filter((item) => !topicOf(person, item)).map((item) => ({ person, topic: null, items: [item] })),
    ]
  }

  /**
   * Each Topic with its Items below, then the Items without one. `details` gives
   * what is written below a title, `end` what closes its line.
   */
  function tree(groups, details, end = () => null) {
    const byStatus = (a, b) => order(a) - order(b)
    const entry = (person, work, where, inside = []) => {
      const { t, language } = person
      const day = when(language, work.status === 'done' ? work.end : work.due)
      const shown = day && work.status !== 'done' ? `${t.due} ${day}` : day
      return el(
        'li', '',
        line(person, work, mark(person, work), titled(person, work, details(work, where)), el('span', 'when', shown), end(person)),
        inside.length > 0 ? el('ul', '', ...inside.toSorted(byStatus).map((item) => entry(person, item, 'topic'))) : null,
      )
    }
    const topics = groups.filter(({ topic }) => topic).sort((a, b) => byStatus(a.topic, b.topic))
    const loose = groups.filter(({ topic }) => !topic).sort((a, b) => byStatus(a.items[0], b.items[0]))
    return [
      topics.length > 0 ? el('ul', 'tree', ...topics.map(({ person, topic, items }) => entry(person, topic, 'top', items))) : null,
      topics.length > 0 && loose.length > 0 ? el('h3', 'loose', page.t.quickItems) : null,
      loose.length > 0 ? el('ul', 'tree loose-items', ...loose.map(({ person, items }) => entry(person, items[0], 'top'))) : null,
    ]
  }

  /** The small menu inside a view. `options` are `[value, ...what is shown]`; the value of all is ''. */
  function filters(name, label, options) {
    const now = chosenView.get(name) ?? ''
    const group = el('div', 'filters', ...options.map(([value, ...shown]) => {
      const button = el('button', 'filter', ...shown)
      button.type = 'button'
      button.setAttribute('aria-pressed', String(value === now))
      button.onclick = () => {
        show({ [name]: value })
        document.querySelector('.filter[aria-pressed="true"]')?.focus()
      }
      return button
    }))
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', label)
    return group
  }

  /** A choice kept in the address, if it is still there to choose. */
  function choice(name, values) {
    if (!values.includes(chosenView.get(name))) chosenView.delete(name)
    return chosenView.get(name)
  }

  /** Current status: a card for each person. */
  function statusView({ people, t }) {
    const names = [...new Set(people.map(({ name }) => name))]
    const only = choice('person', names)
    const cards = people.filter(({ name }) => !only || name === only).map((person) => {
      const root = card(person)
      if (person.newer) return root
      const counts = STATUSES.map((status) => [status, person.items.filter((item) => item.status === status).length])
      if (person.items.length > 0) {
        root.append(el('p', 'counts', ...counts.filter(([, count]) => count > 0).map(([status, count]) =>
          el('span', '', dot({ status }), `${text(person.data.statuses?.[status]) || status} ${count}`,
            status === 'done' ? ` · ${person.t.lastDays}` : ''))))
      }
      const empty = person.topics.length + person.items.length === 0
      root.append(...tree(groupsOf(person), (work, where) => [where === 'top' ? place(work) : '', work.type, work.stage]).filter(Boolean))
      if (empty) root.append(el('p', 'empty', person.t.none))
      return root
    })
    const options = names.map((name) => [name, avatar(people.find((person) => person.name === name)), name])
    return [names.length > 1 ? filters('person', t.byPerson, [['', t.everyone], ...options]) : null, ...cards]
  }

  const who = (person) => el('span', 'who', avatar(person), person.name)

  /** HOT: a card for each project, with the work of everyone who marked it. */
  function hotView({ people, t }) {
    const status = choice('status', STATUSES)
    const groups = people.flatMap((person) => groupsOf(person, (work) => work.hot === true))
    if (groups.length === 0) return [el('p', 'empty', t.noHot)]
    // Only the Items are counted: a Topic is there to say where they belong.
    const items = groups.flatMap((group) => group.items)
    const count = (wanted) => el('span', '', String(items.filter((item) => !wanted || item.status === wanted).length))
    const fits = (work) => !status || work.status === status
    const shown = groups
      .filter(({ topic, items }) => items.some(fits) || (topic && items.length === 0 && fits(topic)))
      .map((group) => ({ ...group, items: group.items.filter(fits) }))
    const projects = [...Map.groupBy(shown, ({ topic, items }) => text((topic ?? items[0]).project))]
    return [
      filters('status', t.byStatus, [['', t.everyStatus, count()], ...STATUSES.map((id) => [id, dot({ status: id }), t.statuses[id], count(id)])]),
      ...projects.sort(([a], [b]) => a.localeCompare(b)).map(([name, groups]) =>
        el('section', 'card shared', el('h2', '', name), ...tree(groups, (work) => [work.type, work.stage], who))),
      shown.length === 0 ? el('p', 'empty', t.noStatus) : null,
    ]
  }

  /** What has a due date and is not done, by day. */
  function listDue(people) {
    const hasDue = (work) => (isOpen(work) || work.status === 'suspended') && !Number.isNaN(daysTo(work.due))
    return people.flatMap((person) => {
      const topics = person.topics.filter(hasDue)
      const items = person.items.filter(hasDue)
      // An open Item that ends with its Topic is only counted in the line of the Topic.
      const isInside = (item, topic) => isOpen(item) && topicOf(person, item) === topic && item.due === topic.due
      return [
        ...topics.map((work) => ({ person, work, inside: items.filter((item) => isInside(item, work)).length })),
        ...items.filter((item) => !topics.some((topic) => isInside(item, topic))).map((work) => ({ person, work, inside: 0 })),
      ]
    }).sort((a, b) => a.work.due.localeCompare(b.work.due) || text(a.work.title).localeCompare(text(b.work.title)))
  }

  /** Due dates: one list for the whole team. */
  function dueView({ people, language, t }) {
    const far = new Intl.RelativeTimeFormat(language, { numeric: 'auto' })
    const entry = ({ person, work, inside }) => {
      const days = daysTo(work.due)
      const weekday = new Date(`${work.due}T00:00`).toLocaleDateString(language, { weekday: 'short' })
      return el('li', '', line(
        person, work,
        el('span', 'day', `${weekday} ${when(language, work.due)}`,
          days === 0 ? null : el('small', '', isLate(work) ? t.daysLate(-days) : far.format(days, 'day'))),
        mark(person, work), titled(person, work, [place(work), inside > 0 ? t.openItems(inside) : '']), who(person),
      ))
    }
    const all = Map.groupBy(listDue(people), ({ work }) => {
      const days = daysTo(work.due)
      // As in Twice, what is suspended is never late.
      if (days < 0) return isOpen(work) ? 'late' : 'paused'
      return days === 0 ? 'today' : days <= 7 ? 'week' : 'later'
    })
    if (all.size === 0) return [el('p', 'empty', t.noDue)]
    return ['late', 'today', 'week', 'later', 'paused'].filter((id) => all.has(id)).map((id) => el(
      'section', `card shared dates ${id}`, el('h2', '', t[id], el('span', '', String(all.get(id).length))),
      el('ul', '', ...all.get(id).map(entry)),
    ))
  }

  /** Each view: its name in `TEXTS`, its icon and what it shows. */
  const VIEWS = {
    status: ['title', 'M4 6h.01M4 12h.01M4 18h.01M9 6h11M9 12h11M9 18h11', statusView],
    hot: ['hot', 'm12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.2-4.1 5.8-.8z', hotView],
    due: ['due_dates', 'M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V7A1.5 1.5 0 0 1 5 5.5zM3.5 10h17M8 3v4M16 3v4', dueView],
  }

  /** What every view needs: `people`, `language`, `t`, and `broken` when someone cannot be read. */
  let page = null

  /** Show the page again after a change of view or filter. */
  function show(change = {}) {
    for (const [name, value] of Object.entries(change)) {
      if (value) chosenView.set(name, value)
      else chosenView.delete(name)
    }
    const view = choice('view', Object.keys(VIEWS)) ?? 'status'
    const { people, t, broken } = page
    const [name, , draw] = VIEWS[view]
    document.querySelector('h1').textContent = t[name]
    document.querySelector('main').replaceChildren(...[
      broken ? el('p', 'notice', t.broken) : null,
      // Their card says it already.
      ...(view === 'status' ? [] : people.filter(({ newer }) => newer).map((person) => el('p', 'notice', `${person.name}: ${t.newer}`))),
      ...(people.length > 0 ? draw(page) : [broken ? null : el('p', 'empty', t.none)]),
    ].filter(Boolean))
    for (const button of document.querySelectorAll('.view')) {
      if (button.dataset.view === view) button.setAttribute('aria-current', 'page')
      else button.removeAttribute('aria-current')
    }
    // Without a step back in the browser for every click.
    if (Object.keys(change).length > 0) location.replace(`#${chosenView}`)
  }

  function menu() {
    const { people, t } = page
    const late = listDue(people).filter(({ work }) => isLate(work)).length
    const nav = document.querySelector('nav')
    nav.setAttribute('aria-label', t.views)
    nav.append(...Object.entries(VIEWS).map(([view, [name, icon]]) => {
      const badge = view === 'due' && late > 0 ? el('span', 'badge', String(late)) : null
      if (badge) badge.title = t.late
      const button = el('button', 'view', svg('', '0 0 24 24', [['path', { d: icon }]]), el('span', '', t[name]), badge)
      button.type = 'button'
      button.dataset.view = view
      button.onclick = () => {
        show({ view })
        scrollTo(0, 0)
      }
      return button
    }))
  }

  /* ---------- Notes: only the parts named here (see `notes.ts`) ---------- */

  const TAGS = {
    paragraph: 'p', blockquote: 'blockquote', codeBlock: 'pre', horizontalRule: 'hr',
    bulletList: 'ul', orderedList: 'ol', listItem: 'li', taskList: 'ul', taskItem: 'li',
    table: 'table', tableRow: 'tr', tableHeader: 'th', tableCell: 'td',
  }
  const MARKS = { bold: 'strong', italic: 'em', strike: 's', code: 'code' }

  function webLink(href, shown) {
    const link = el('a', '', shown)
    link.href = href
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    return link
  }

  function note(node) {
    if (node?.type === 'hardBreak') return [el('br')]
    if (node?.type === 'text') {
      let shown = document.createTextNode(text(node.text))
      for (const mark of list(node.marks)) {
        if (Object.hasOwn(MARKS, mark)) shown = el(MARKS[mark], '', shown)
      }
      return [/^(https?|mailto):/i.test(text(node.href)) ? webLink(node.href, shown) : shown]
    }
    const inside = list(node?.content).flatMap(note)
    if (node?.type === 'heading') {
      // Below the titles of the panel.
      return [el(`h${Math.min(6, Math.max(1, Number(node.level) || 1) + 3)}`, '', ...inside)]
    }
    if (!Object.hasOwn(TAGS, node?.type)) return []
    const block = el(TAGS[node.type], '', ...inside)
    if (node.type === 'orderedList') block.start = Number(node.start) || 1
    if (node.type === 'taskItem') {
      block.className = 'task'
      block.prepend(el('span', '', node.checked === true ? '☑' : '☐'))
    }
    // A wide table scrolls by itself.
    return [node.type === 'table' ? el('div', 'scroll', block) : block]
  }

  /* ---------- A Topic or an Item: in its panel, and in the report ---------- */

  const panel = document.querySelector('dialog')
  // Outside the panel there is only its backdrop.
  panel.onclick = (event) => {
    // Nothing is returned: `false` would stop the links and the boxes inside.
    if (event.target === panel) panel.close()
  }

  /** Other Topics or Items, to open. On paper they are only named. */
  const others = (person, works, onPaper) => el('ul', '', ...works.map((work) => {
    if (onPaper) return el('li', '', text(work.title))
    const button = el('button', 'row', mark(person, work), el('span', 'text', text(work.title)))
    button.type = 'button'
    button.onclick = () => openPanel(person, work)
    return el('li', '', button)
  }))

  /** All there is about a Topic or an Item, below its title. On paper links cannot be followed. */
  function details(person, item, label, onPaper = false) {
    const { t, language, data } = person
    const isTopic = person.topics.includes(item)
    const ofTopic = item.status === null ? t.noItems : item.awaitingRelease === true ? t.toRelease : ''
    const facts = [
      [t.status, (isTopic && ofTopic) || text(data.statuses?.[item.status]) || item.status],
      [t.priority, text(item.priority)],
      [t.type, text(item.type)],
      [t.stage, text(item.stage)],
      [t.owner, onPaper ? '' : person.name],
      [t.start, when(language, item.start)],
      [t.due, when(language, item.due)],
      [t.end, when(language, item.end)],
      [t.changed, when(language, item.updated, true)],
    ].filter(([, value]) => value)
    const parts = [el('dl', '', ...facts.flatMap(([name, value]) => [el('dt', '', name), el('dd', '', value)]))]

    const inside = isTopic ? person.items.filter((other) => topicOf(person, other) === item) : []
    if (inside.length > 0) parts.push(el(label, '', t.items), others(person, inside, onPaper))

    for (const mode of ['related', 'depends_on', 'blocks']) {
      const works = list(item.related)
        .filter((relation) => relation?.mode === mode)
        // A position in the list as it was sent, before anything was left out.
        .map((relation) => list(data.items)[relation.item])
        .filter((other) => person.items.includes(other))
      if (works.length > 0) parts.push(el(label, '', t[mode]), others(person, works, onPaper))
    }

    const urls = list(item.urls).filter((url) => /^https?:/i.test(text(url?.href)))
    if (urls.length > 0) {
      parts.push(el(label, '', 'URL'), el('ul', 'urls', ...urls.map((url) => {
        const title = text(url.title)
        return onPaper && title
          ? el('li', '', title, el('br'), webLink(url.href, url.href))
          : el('li', '', webLink(url.href, title || url.href))
      })))
    }

    const notes = list(item.notes).flatMap(note)
    if (notes.length > 0) parts.push(el(label, '', t.notes), el('div', 'notes', ...notes))
    return parts
  }

  function openPanel(person, item) {
    const { t, language } = person
    const close = el('button', 'close', '×')
    close.type = 'button'
    close.title = t.close
    close.setAttribute('aria-label', t.close)
    close.onclick = () => panel.close()
    const title = el('h2', '', text(item.title))
    title.id = 'panel-title'

    const path = el('p', 'path', place(item))
    const topic = topicOf(person, item)
    if (topic) {
      const link = el('button', 'topic-link', text(topic.title))
      link.type = 'button'
      link.onclick = () => openPanel(person, topic)
      path.replaceChildren(...(text(item.project) ? [`${item.project} › `] : []), link)
    }

    panel.className = ''
    panel.lang = language
    panel.setAttribute('aria-labelledby', title.id)
    panel.replaceChildren(el(
      'div', 'panel', close, kind(person, item), path, title, ...details(person, item, 'h3'),
    ))
    if (!panel.open) panel.showModal()
    panel.scrollTop = 0
  }

  const reportItem = (person, item) => el(
    'li', 'item', el('p', 'path', place(item)), el('h4', '', text(item.title)), ...details(person, item, 'h5', true),
  )

  /** A person in the report: the Items by status, and the Topics. */
  function reportPerson(person) {
    const { t, data } = person
    const root = card(person)
    if (person.newer) return root
    const group = (className, title, works, empty) => el(
      'div', className, el('h3', '', ...title),
      works.length > 0 ? el('ul', '', ...works.map((work) => reportItem(person, work))) : el('p', 'empty', empty),
    )
    for (const status of STATUSES) {
      if (status === 'todo' && person.topics.length > 0) {
        root.append(group('group topics', [t.topics, el('span', '', String(person.topics.length))], person.topics))
      }
      const items = person.items.filter((item) => item.status === status)
      // In a report of chosen parts, an empty status would say what is not true.
      if (items.length === 0 && (status !== 'in_progress' || person.chosen)) continue
      const count = el('span', '', status === 'done' ? t.lastDays : String(items.length))
      root.append(group('group', [dot({ status }), text(data.statuses?.[status]) || status, count], items, t.empty))
    }
    return root
  }

  /** What is printed instead of the page: every Topic and Item with all its details. */
  function report(people, language, t, broken) {
    const now = new Date().toLocaleString(language === 'it' ? 'it' : 'en-GB', { dateStyle: 'long', timeStyle: 'short' })
    return el(
      'div', 'report', el('h1', '', t.title), el('p', 'path', `${t.report} ${now}`),
      broken ? el('p', 'notice', t.incomplete) : null,
      ...people.map(reportPerson),
    )
  }

  /* ---------- Choosing what goes in the report ---------- */

  /** Topics and Items of the report; null for all of them. */
  let chosen = null

  /** Each person with the chosen parts only, without who has none. */
  const onlyChosen = (people) => chosen === null ? people : people
    .map((person) => ({
      ...person,
      chosen: true,
      topics: person.topics.filter((topic) => chosen.has(topic)),
      items: person.items.filter((item) => chosen.has(item)),
    }))
    // Who cannot be read stays: the report must say so.
    .filter((person) => person.newer || person.topics.length + person.items.length > 0)

  /**
   * One box for everything, for each person, Topic and Item. That of a Topic says
   * whether the Topic itself is in; a line in it, that only some of its Items are.
   */
  function openChoice(people, language, t) {
    const picked = new Set(people.flatMap((person) => [...person.topics, ...person.items]))
    const boxes = []
    const ok = el('button', 'pdf', t.print)

    function update() {
      for (const { input, works, own } of boxes) {
        input.checked = own ? picked.has(own) : works.every((work) => picked.has(work))
        input.indeterminate = !input.checked && works.some((work) => picked.has(work))
      }
      ok.disabled = picked.size === 0
    }

    /** `works` is all that the box turns on and off; `own` the Topic or Item it stands for. */
    function box(works, own, ...shown) {
      const input = el('input')
      input.type = 'checkbox'
      boxes.push({ input, works, own })
      input.onchange = () => {
        const on = own ? !picked.has(own) : !works.every((work) => picked.has(work))
        for (const work of works) {
          if (on) picked.add(work)
          else picked.delete(work)
        }
        update()
      }
      return el('label', 'pick', input, ...shown)
    }

    const workBox = (person, work, works, where) =>
      box(works, work, mark(person, work), el('span', 'text', text(work.title), where ? el('small', '', where) : null))
    const itemList = (person, items, where = () => '') =>
      el('ul', '', ...items.map((item) => el('li', '', workBox(person, item, [item], where(item)))))

    const lists = people.filter((person) => person.topics.length + person.items.length > 0).map((person) => {
      const byTopic = Map.groupBy(person.items, (item) => topicOf(person, item))
      const loose = byTopic.get(null) ?? []
      const rows = person.topics.map((topic) => {
        const items = byTopic.get(topic) ?? []
        return el('li', '', workBox(person, topic, [topic, ...items], text(topic.project)), items.length > 0 ? itemList(person, items) : null)
      })
      if (loose.length > 0) {
        const list = itemList(person, loose, place)
        rows.push(rows.length > 0 ? el('li', '', box(loose, null, el('span', 'text', person.t.otherItems)), list) : el('li', '', list))
      }
      const root = el('section', '', el('h3', '', box([...person.topics, ...person.items], null, person.name)), el('ul', '', ...rows))
      root.lang = person.language
      return root
    })

    const cancel = el('button', 'pdf', t.cancel)
    cancel.type = ok.type = 'button'
    cancel.onclick = () => panel.close()
    ok.classList.add('main')
    ok.onclick = () => {
      panel.close()
      chosen = picked
      print()
    }
    const title = el('h2', '', t.choose)
    title.id = 'panel-title'
    panel.className = 'choice'
    panel.lang = language
    panel.setAttribute('aria-labelledby', title.id)
    panel.replaceChildren(el(
      'div', 'panel', title,
      el('div', 'picks', lists.length > 1 ? box([...picked], null, t.all) : null, ...lists),
      el('footer', '', cancel, ok),
    ))
    update()
    panel.showModal()
  }

  /* ---------- Keeping it up to date ---------- */

  const opened = Date.now()
  /** The report, while it is printed. */
  let printed = null
  /** Reload after a while, but never under the eyes of who is using the page. */
  function refresh() {
    if (Date.now() - opened < REFRESH_MS || document.hidden || printed) return
    if (document.querySelector('dialog').open || String(document.getSelection())) return
    location.reload()
  }
  setInterval(refresh, 5_000)
  document.addEventListener('visibilitychange', refresh)

  /* ---------- All together, once every file has been read ---------- */

  function read(data) {
    const language = data.language === 'it' ? 'it' : 'en'
    const newer = !(Number(data.format) <= FORMAT)
    // What this page may not understand is not shown.
    const works = (value) => (newer ? [] : list(value))
    return {
      data,
      language,
      t: TEXTS[language],
      name: text(data.name) || '?',
      newer,
      // None from a Twice up to version 4.6.
      topics: works(data.topics).filter((topic) => topic?.status === null || STATUSES.includes(topic?.status)),
      items: works(data.items).filter((item) => STATUSES.includes(item?.status)),
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const scripts = [...document.querySelectorAll('script[src]')]
    let broken = scripts.some((script) => !said.has(script) && !missing.has(script))
    const people = []
    for (const data of said.values()) {
      if (data && typeof data === 'object') people.push(read(data))
      else broken = true
    }
    people.sort((a, b) => a.name.localeCompare(b.name))

    const language = people[0]?.language ?? (navigator.language.startsWith('it') ? 'it' : 'en')
    const t = TEXTS[language]
    document.documentElement.lang = language
    document.title = t.page
    document.querySelector('.brand span').textContent = t.page
    const pdf = document.querySelector('.pdf')
    pdf.textContent = t.pdf
    const isEmpty = people.every((person) => person.topics.length + person.items.length === 0)
    pdf.onclick = () => (isEmpty ? print() : openChoice(people, language, t))
    window.addEventListener('beforeprint', () => {
      printed?.remove()
      printed = report(onlyChosen(people), language, t, broken)
      document.body.append(printed)
    })
    window.addEventListener('afterprint', () => {
      printed?.remove()
      printed = null
      // From the menu of the browser everything is printed.
      chosen = null
    })

    // The vaults of one person have the same colour.
    const names = [...new Set(people.map(({ name }) => name))]
    for (const person of people) person.color = COLORS[names.indexOf(person.name) % COLORS.length]
    page = { people, language, t, broken }
    menu()
    show()
  })
})()
