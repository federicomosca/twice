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
      title: 'Su cosa stiamo lavorando', page: 'Dashboard del team', pdf: 'Esporta PDF', report: 'Report del',
      incomplete: 'Report incompleto: i dati di almeno una persona non erano leggibili.',
      updated: 'Aggiornato', empty: 'Niente in corso', none: 'Niente da mostrare', lastDays: 'ultimi 7 giorni',
      newer: 'Questa parte arriva da una versione più recente di TWICE. Per vederla, aggiorna TWICE e riapri la pagina.',
      broken: 'I dati di qualcuno non si leggono ancora: forse si stanno sincronizzando. Ricarica la pagina tra poco.',
      high: 'Priorità alta', status: 'Stato', priority: 'Priorità', type: 'Tipo', stage: 'Stage', owner: 'Di',
      start: 'Inizio', due: 'Scadenza', end: 'Fine', changed: 'Ultima modifica', notes: 'Note', close: 'Chiudi',
      topics: 'Topic', toRelease: 'Da rilasciare', noItems: 'Senza Item', items: 'Item',
      choose: 'Cosa inserire nel report', all: 'Tutto', otherItems: 'Altri Item', cancel: 'Annulla', print: 'Crea il PDF',
      related: 'Collegato a', depends_on: 'Dipende da', blocks: 'Blocca',
    },
    en: {
      title: 'What we are working on', page: 'Team dashboard', pdf: 'Export PDF', report: 'Report of',
      incomplete: 'Incomplete report: the data of at least one person could not be read.',
      updated: 'Updated', empty: 'Nothing in progress', none: 'Nothing to show', lastDays: 'last 7 days',
      newer: 'This part comes from a newer version of TWICE. To see it, update TWICE and open the page again.',
      broken: 'The data of someone cannot be read yet: it may still be syncing. Reload the page in a while.',
      high: 'High priority', status: 'Status', priority: 'Priority', type: 'Type', stage: 'Stage', owner: 'Owner',
      start: 'Start', due: 'Due', end: 'End', changed: 'Last change', notes: 'Notes', close: 'Close',
      topics: 'Topics', toRelease: 'To release', noItems: 'No Items', items: 'Items',
      choose: 'What to put in the report', all: 'Everything', otherItems: 'Other Items', cancel: 'Cancel', print: 'Make the PDF',
      related: 'Related to', depends_on: 'Depends on', blocks: 'Blocks',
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
    const icon = svg('high', '0 0 48 48', [
      ['path', { fill: '#F44336', d: 'M21.2,44.8l-18-18c-1.6-1.6-1.6-4.1,0-5.7l18-18c1.6-1.6,4.1-1.6,5.7,0l18,18c1.6,1.6,1.6,4.1,0,5.7l-18,18C25.3,46.4,22.7,46.4,21.2,44.8z' }],
      ['path', { fill: '#fff', d: 'M21.7 13h4.6l-.5 15.1h-3.6zM24 30.3a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z' }],
    ])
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

  const mark = (person, work) => (person.topics.includes(work) ? topicMark(work) : dot(work))

  /** The Topic of an Item, when it is shown too. */
  const topicOf = (person, item) => {
    // A position in the list as it was sent, before anything was left out.
    const topic = list(person.data.topics)[item.inTopic]
    return person.topics.includes(topic) ? topic : null
  }

  /** `item` can be a Topic too, as in what follows. */
  function row(person, item) {
    const { t, language } = person
    const day = item.status === 'done' ? when(language, item.end) : when(language, item.due)
    const details = [place(item), text(item.type), text(item.stage)].filter(Boolean).join(' · ')
    const button = el(
      'button', 'row', mark(person, item),
      el('span', 'text', text(item.title), item.highPriority === true ? highMark(t) : null, el('small', '', details)),
      day ? el('span', 'when', item.status === 'done' ? day : `${t.due} ${day}`) : null,
    )
    button.type = 'button'
    button.onclick = () => openPanel(person, item)
    return el('li', '', button)
  }

  /** `show` makes the line of an Item, or all of it in the report; of a Topic too. */
  function section(person, color, show = row) {
    const { t, language, name, data } = person
    const avatar = el('i', 'avatar', [...name][0]?.toUpperCase() ?? '')
    avatar.style.background = color
    avatar.setAttribute('aria-hidden', 'true')
    const updated = when(language, data.updated, true)
    const root = el(
      'section', 'person',
      el('header', '', avatar, el('h2', '', name), updated ? el('span', '', `${t.updated} ${updated}`) : null),
    )
    root.lang = language
    if (person.newer) {
      root.append(el('p', 'empty', t.newer))
      return root
    }
    const groups = el('div', 'groups')
    for (const status of STATUSES) {
      if (status === 'todo' && person.topics.length > 0) {
        groups.append(el(
          'div', 'group topics',
          el('h3', '', t.topics, el('span', '', String(person.topics.length))),
          el('ul', '', ...person.topics.map((topic) => show(person, topic))),
        ))
      }
      const items = person.items.filter((item) => item.status === status)
      // In a report of chosen parts, an empty status would say what is not true.
      if (items.length === 0 && (status !== 'in_progress' || person.chosen)) continue
      groups.append(el(
        'div', 'group',
        el('h3', '', dot({ status }), text(data.statuses?.[status]) || status,
          el('span', '', status === 'done' ? t.lastDays : String(items.length))),
        items.length > 0 ? el('ul', '', ...items.map((item) => show(person, item))) : el('p', 'empty', t.empty),
      ))
    }
    root.append(groups)
    return root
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
      'div', 'panel', close, path, title, ...details(person, item, 'h3'),
    ))
    if (!panel.open) panel.showModal()
    panel.scrollTop = 0
  }

  const reportItem = (person, item) => el(
    'li', 'item', el('p', 'path', place(item)), el('h4', '', text(item.title)), ...details(person, item, 'h5', true),
  )

  /** What is printed instead of the page: every Topic and Item with all its details. */
  function report(people, language, t, broken) {
    const now = new Date().toLocaleString(language === 'it' ? 'it' : 'en-GB', { dateStyle: 'long', timeStyle: 'short' })
    return el(
      'div', 'report', el('h1', '', t.title), el('p', 'path', `${t.report} ${now}`),
      broken ? el('p', 'notice', t.incomplete) : null,
      ...people.map((person, i) => section(person, COLORS[i % COLORS.length], reportItem)),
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
    const main = document.querySelector('main')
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
    document.querySelector('h1').textContent = t.title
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

    if (broken) main.append(el('p', 'notice', t.broken))
    main.append(...people.map((person, i) => section(person, COLORS[i % COLORS.length])))
    if (people.length === 0 && !broken) main.append(el('p', 'empty', t.none))
  })
})()
