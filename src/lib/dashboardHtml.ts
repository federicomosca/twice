/**
 * The team dashboard as one self-contained HTML file: nothing loaded from
 * outside, so it opens from any synced folder. Its only script opens the print
 * dialog, and the policy below allows that exact text and no other.
 */
import { MONTH_ABBR, MONTH_ABBR_IT } from './formatDate'
import type { DashboardLanguage } from './dashboardPref'

export type DashboardPerson = { id: string; name: string; role: string }

export type DashboardItem = {
  title: string
  project: string
  tema: string | null
  status: 'in_progress' | 'todo' | 'suspended' | 'done'
  highPriority: boolean
  type: string | null
  stage: string | null
  /** Done, but not in production yet. */
  awaitingRelease: boolean
  toRelease: boolean
  /** Local calendar days `YYYY-MM-DD`. */
  due: string | null
  doneOn: string | null
  updated: Date | null
  people: DashboardPerson[]
}

export type DashboardData = {
  people: DashboardPerson[]
  owner: string
  statusLabels: Record<DashboardItem['status'], string>
  items: DashboardItem[]
}

const PRINT_SCRIPT = "document.querySelector('.pdf').onclick=()=>print()"
/** SHA-256 of PRINT_SCRIPT: change them together. */
const PRINT_HASH = 'sha256-JKnWOhyjN+2Z1CTLrZN640/L1ocwEM6CvqGpFJStCY4='

const TEXT = {
  it: {
    title: 'Su cosa stiamo lavorando',
    page: 'Dashboard del team',
    updated: 'Ultimo aggiornamento',
    due: 'Scade',
    noDue: 'Senza scadenza',
    changed: 'Modificato',
    with: 'Con',
    high: 'Priorità alta',
    pdf: 'Esporta PDF',
    empty: 'Nessun task in corso',
    none: 'Niente da mostrare',
    lastDays: 'ultimi 7 giorni',
    days: ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'],
    source: (owner: string) =>
      `Pagina di sola lettura creata da Twice sul PC di ${owner}. Finché Twice è aperto si aggiorna a ogni modifica e almeno ogni ora: se l’ora in alto è vecchia, Twice è chiuso o la cartella non si sta sincronizzando. Ricarica la pagina per vedere le novità.`,
    scope:
      'Contiene solo i task non nascosti dalla dashboard. Appunti, documenti, collegamenti, clienti, email e ore di lavoro non vengono inclusi.',
  },
  en: {
    title: 'What we are working on',
    page: 'Team dashboard',
    updated: 'Last updated',
    due: 'Due',
    noDue: 'No due date',
    changed: 'Changed',
    with: 'With',
    high: 'High priority',
    pdf: 'Export PDF',
    empty: 'No task in progress',
    none: 'Nothing to show',
    lastDays: 'last 7 days',
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    source: (owner: string) =>
      `Read-only page made by Twice on ${owner}’s PC. While Twice is open it updates after every change and at least every hour: if the time above is old, Twice is closed or the folder is not syncing. Reload the page to see what is new.`,
    scope:
      'It only holds the tasks not hidden from the dashboard. Notes, documents, links, clients, emails and hours are not included.',
  },
}

const COLORS = ['#2a7d73', '#3d6ea8', '#8b5a9e', '#a8552a', '#b03a5b', '#5c6b7a']

const CSS = `
:root{color-scheme:light dark;--ink:light-dark(#1b2420,#e2e7e4);--soft:light-dark(#3d4a43,#bcc5c0);--muted:light-dark(#5e6b65,#98a39d);--paper:light-dark(#eef2ef,#121614);--panel:light-dark(#fff,#1a1f1c);--line:light-dark(#e4eae6,#2a312d);--accent:light-dark(#2f7d5b,#5fc196);--accent-soft:light-dark(#e3f1ea,#1f3329);--blue:light-dark(#3d6ea8,#6a9bd1);--amber:light-dark(#9a6528,#c49a5a);--grey:#8a8f8c}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.45 Inter,"Segoe UI",system-ui,sans-serif;overflow-wrap:anywhere}
h1,h2,h3,h4,p,ul{margin:0;padding:0}ul{list-style:none}
.wrap{max-width:1240px;margin:auto;padding:clamp(16px,3vw,32px)}
.top{display:flex;flex-wrap:wrap;align-items:center;gap:14px 16px;margin-bottom:28px}
.logo{width:44px;height:44px;flex:none}
h1{flex:1 1 260px;font-size:clamp(25px,3.4vw,34px);line-height:1.1;font-weight:650;letter-spacing:-.02em;text-wrap:balance}
.updated{background:var(--accent-soft);border-radius:12px;padding:10px 16px;font-size:14px;color:var(--soft)}.updated b{display:block;color:var(--accent);font-size:17px}
.pdf{font:inherit;font-size:14px;color:var(--ink);background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 16px;cursor:pointer}.pdf:hover{border-color:var(--accent)}
h2{font-size:18px;font-weight:600;display:flex;align-items:center;gap:7px;margin:0 0 12px}h2 span{color:var(--muted);font-weight:400;font-size:15px}
.dot{width:17px;height:17px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6}
.in_progress{color:var(--blue)}.todo{color:var(--accent)}.suspended{color:var(--amber)}.done,.awaiting{color:var(--grey)}.done{fill:currentColor}.awaiting{fill:#fff}
.people{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px;margin-bottom:32px}
.person,.panel{background:var(--panel);border-radius:16px;box-shadow:0 1px 2px #14281e0f,0 8px 24px #14281e0a;padding:18px 20px}
.person>header{display:flex;align-items:center;gap:10px;padding-bottom:14px}.person h3{font-size:18px;font-weight:600}.person header span{color:var(--muted);font-size:14px;margin-left:auto;text-align:right}
.av{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;font-size:13px;font-style:normal;font-weight:600;color:#fff;flex:none}.person header .av{width:34px;height:34px;font-size:16px}
article,.empty{border-top:1px solid var(--line);padding:14px 0}article:last-child,.empty{padding-bottom:0}.empty{color:var(--muted)}
.path{font-size:13px;color:var(--muted)}.high{width:15px;height:15px;margin-left:6px;vertical-align:-2px}
h4{font-size:16px;font-weight:600;line-height:1.35;display:flex;gap:7px;margin:5px 0 9px}h4 .dot,li .dot{margin-top:3px}
.tag{display:inline-block;font-size:13px;background:var(--paper);color:var(--soft);border-radius:6px;padding:1px 8px;margin-right:6px}
.meta{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 12px;font-size:13px;color:var(--muted);margin-top:10px}.meta b{color:var(--ink);font-weight:600}
.lists{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:14px;align-items:start}.side{display:grid;gap:14px}
.group+.group{margin-top:16px}.group h3{font-size:13px;font-weight:500;color:var(--muted)}
li{display:grid;grid-template-columns:17px minmax(0,1fr) 110px 104px;gap:8px;align-items:start;padding:9px 0;border-top:1px solid var(--line)}li:first-child{border:0}.side li{grid-template-columns:17px minmax(0,1fr) 110px 48px}
small{display:block;color:var(--muted);font-size:13px}.who{display:grid;gap:4px}.who span{display:flex;align-items:center;gap:6px;font-size:14px}.when{font-size:13px;color:var(--muted);text-align:right;padding-top:2px}
footer{margin-top:28px;color:var(--muted);font-size:13px;display:grid;gap:4px;max-width:90ch}
@media(max-width:900px){.lists{grid-template-columns:minmax(0,1fr)}}
@media(max-width:480px){li,.side li{grid-template-columns:17px minmax(0,1fr) auto}.text{grid-column:2/4}.who{grid-column:2}.when{grid-column:3}}
@page{margin:12mm}@media print{.pdf{display:none}:root{color-scheme:light}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{background:#fff}.person,.panel{box-shadow:none;border:1px solid #ccc;break-inside:avoid}}
`

const LOGO = `<svg class="logo" viewBox="0 0 128 128" aria-hidden="true"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#17302a"/><stop offset="1" stop-color="#0a1512"/></linearGradient><linearGradient id="arc" x1="22" y1="22" x2="106" y2="106" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#8fffd0"/><stop offset="1" stop-color="#14a06a"/></linearGradient></defs><rect width="128" height="128" rx="30" fill="url(#bg)"/><g transform="rotate(-45 64 64)"><g fill="none" stroke="url(#arc)" stroke-width="9" stroke-linecap="round"><path d="M93.7 34.3 A42 42 0 1 0 93.7 93.7"/><path d="M81 47 A24 24 0 1 0 81 81"/></g><circle cx="64" cy="64" r="9" fill="#8fffd0"/></g></svg>`

const HIGH_PATHS = `<path fill="#F44336" d="M21.2,44.8l-18-18c-1.6-1.6-1.6-4.1,0-5.7l18-18c1.6-1.6,4.1-1.6,5.7,0l18,18c1.6,1.6,1.6,4.1,0,5.7l-18,18C25.3,46.4,22.7,46.4,21.2,44.8z"/><path fill="#fff" d="M21.7 13h4.6l-.5 15.1h-3.6zM24 30.3a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z"/>`

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]!)
}

function dot(kind: string): string {
  return `<svg class="dot ${kind}" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="4.55"/></svg>`
}

function clock(date: Date): string {
  return [date.getHours(), date.getMinutes()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

export function renderDashboard(
  data: DashboardData,
  language: DashboardLanguage,
  now: Date,
): string {
  const t = TEXT[language]
  const months = language === 'it' ? MONTH_ABBR_IT : MONTH_ABBR
  const dayMonth = (month: number, day: number, year: number) =>
    `${day} ${months[month]}${year === now.getFullYear() ? '' : ` ${year}`}`
  const day = (ymd: string) => {
    const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
    return dayMonth(m! - 1, d!, y!)
  }
  const localDay = (d: Date) =>
    dayMonth(d.getMonth(), d.getDate(), d.getFullYear())

  const color = (id: string) =>
    COLORS[Math.max(0, data.people.findIndex((p) => p.id === id)) % COLORS.length]
  const avatar = (p: DashboardPerson) =>
    `<i class="av" style="background:${color(p.id)}" aria-hidden="true">${esc([...p.name][0]?.toUpperCase() ?? '')}</i>`
  const who = (item: DashboardItem) =>
    `<div class="who">${item.people.map((p) => `<span>${avatar(p)}${esc(p.name)}</span>`).join('')}</div>`
  const high = (on: boolean) =>
    on
      ? `<svg class="high" viewBox="0 0 48 48" role="img" aria-label="${t.high}"><title>${t.high}</title>${HIGH_PATHS}</svg>`
      : ''
  const path = (item: DashboardItem) =>
    esc(item.tema ? `${item.project} › ${item.tema}` : item.project)
  const tag = (label: string | null) =>
    label ? `<span class="tag">${esc(label)}</span>` : ''

  const byStatus = (status: DashboardItem['status']) =>
    data.items.filter((i) => i.status === status)
  const heading = (status: DashboardItem['status'], note: string | number) =>
    `<h2>${dot(status)}${esc(data.statusLabels[status])} <span>${note}</span></h2>`

  const active = byStatus('in_progress')
  const card = (item: DashboardItem, person: DashboardPerson) => {
    const others = item.people.filter((p) => p.id !== person.id)
    return `<article><p class="path">${path(item)}${high(item.highPriority)}</p>
<h4>${dot('in_progress')}<span>${esc(item.title)}</span></h4>
<p>${tag(item.type)}${tag(item.stage)}</p>
<p class="meta">${item.due ? `<span>${t.due} <b>${day(item.due)}</b></span>` : `<span>${t.noDue}</span>`}${
      item.updated
        ? `<span>${t.changed} ${localDay(item.updated)}, ${clock(item.updated)}</span>`
        : ''
    }${others.length ? `<span>${t.with} ${esc(others.map((p) => p.name).join(', '))}</span>` : ''}</p></article>`
  }
  const people = data.people
    .map((person) => {
      const cards = active
        .filter((i) => i.people.some((p) => p.id === person.id))
        .map((i) => card(i, person))
        .join('')
      return `<section class="person"><header>${avatar(person)}<h3>${esc(person.name)}</h3><span>${esc(person.role)}</span></header>${cards || `<p class="empty">${t.empty}</p>`}</section>`
    })
    .join('')

  const none = `<p class="empty">${t.none}</p>`
  const todo = byStatus('todo')
  const groups = new Map<string, DashboardItem[]>()
  for (const item of todo) {
    const key = path(item)
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  const todoHtml = [...groups]
    .map(
      ([key, items]) =>
        `<div class="group"><h3>${key}</h3><ul>${items
          .map(
            (i) =>
              `<li>${dot('todo')}<div class="text">${esc(i.title)}${high(i.highPriority)}</div>${who(i)}<div class="when">${i.due ? `${t.due} ${day(i.due)}` : t.noDue}</div></li>`,
          )
          .join('')}</ul></div>`,
    )
    .join('')

  const suspended = byStatus('suspended')
  const suspendedHtml = suspended
    .map(
      (i) =>
        `<li>${dot('suspended')}<div class="text">${esc(i.title)}<small>${path(i)}${i.updated ? ` · ${t.changed.toLowerCase()} ${localDay(i.updated)}` : ''}</small></div>${who(i)}</li>`,
    )
    .join('')
  const doneHtml = byStatus('done')
    .map(
      (i) =>
        `<li>${dot(i.awaitingRelease ? 'awaiting' : 'done')}<div class="text">${esc(i.title)} ${i.toRelease ? tag(i.stage) : ''}<small>${path(i)}</small></div>${who(i)}<div class="when">${i.doneOn ? day(i.doneOn) : ''}</div></li>`,
    )
    .join('')

  return `<!DOCTYPE html>
<html lang="${language}"><head><meta charset="utf-8"><title>${t.page}</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src '${PRINT_HASH}'">
<meta name="viewport" content="width=device-width,initial-scale=1"><style>${CSS}</style></head><body><div class="wrap">
<div class="top">${LOGO}<h1>${t.title}</h1><p class="updated">${t.updated}<b>${t.days[now.getDay()]} ${localDay(now)}, ${clock(now)}</b></p><button type="button" class="pdf">${t.pdf}</button></div>
${heading('in_progress', active.length)}<div class="people">${people}</div>
<div class="lists"><section class="panel">${heading('todo', todo.length)}${todoHtml || none}</section>
<div class="side"><section class="panel">${heading('suspended', suspended.length)}${suspendedHtml ? `<ul>${suspendedHtml}</ul>` : none}</section>
<section class="panel">${heading('done', t.lastDays)}${doneHtml ? `<ul>${doneHtml}</ul>` : none}</section></div></div>
<footer><p>${esc(t.source(data.owner))}</p><p>${t.scope}</p></footer>
</div><script>${PRINT_SCRIPT}</script></body></html>
`
}
