import { useEffect, useMemo, useRef, useState } from 'react'
import type { Item, Tema, TreeAccount, TreeProject } from '../db/types'
import {
  formatTrackedDuration,
  listTimeEntriesInRange,
  timeEntryMs,
} from '../db/timeAndActivity'
import { isDesktopApp, saveExportFile } from '../db/desktopStore'
import { formatLocalDate, formatLocalDay, monthAbbr, parseStoredDate } from '../lib/formatDate'
import { loadTimeDashPref, saveTimeDashPref, type TimePeriod, type TimeGroup } from '../lib/timeDashPref'
import {
  groupRows,
  nextLevel,
  rowsInPath,
  toCsv,
  toSlices,
  type Group,
  type ReportLevel,
  type ReportRow,
  type Step,
} from '../lib/timeReport'
import { loadLanguagePref } from '../lib/languagePref'
import { timePdf } from '../lib/timePdf'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'
import { PaneBackNav } from './PaneBackNav'

type Props = {
  tree: TreeAccount[]
  unassignedProjects?: TreeProject[]
  /** When false, there is no Account level (solo workspace). */
  accountsEnabled?: boolean
  onOpenProject: (projectId: string) => void
  onOpenItem?: (itemId: string) => void
  onOpenTema?: (temaId: string) => void
  onBack: () => void
  backLabel?: string
}

/** The slice colours of the light theme, for paper. */
const PDF_COLORS = ['#24674a', '#1d5fc4', '#c2571a', '#7b3f98', '#b4232f', '#0f7f86', '#6b746f']

const PERIODS: { id: TimePeriod; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
]

const GROUPS: { id: TimeGroup; label: string }[] = [
  { id: 'account', label: 'Account' },
  { id: 'project', label: 'Project' },
  { id: 'tema', label: 'Topic' },
]

/** First day of the period holding `day`, and of the one after it. */
function periodBounds(period: TimePeriod, day: Date): { start: Date; end: Date } {
  const y = day.getFullYear()
  const m = day.getMonth()
  if (period === 'year') return { start: new Date(y, 0, 1), end: new Date(y + 1, 0, 1) }
  if (period === 'month') return { start: new Date(y, m, 1), end: new Date(y, m + 1, 1) }
  const monday = day.getDate() - ((day.getDay() + 6) % 7)
  return { start: new Date(y, m, monday), end: new Date(y, m, monday + 7) }
}

function shiftPeriod(period: TimePeriod, day: Date, delta: number): Date {
  const { start } = periodBounds(period, day)
  const y = start.getFullYear()
  const m = start.getMonth()
  if (period === 'year') return new Date(y + delta, 0, 1)
  if (period === 'month') return new Date(y, m + delta, 1)
  return new Date(y, m, start.getDate() + 7 * delta)
}

function periodLabel(period: TimePeriod, start: Date, end: Date): string {
  if (period === 'year') return String(start.getFullYear())
  if (period === 'month') return `${start.getFullYear()} ${monthAbbr(start.getMonth())}`
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1)
  return `${formatLocalDate(start)} – ${formatLocalDate(last)}`
}

/** Stored instants are UTC wall without `Z`. */
function toStorageIso(d: Date): string {
  return d.toISOString().slice(0, 19)
}

/** Every Item and Topic of the tree, with the names around it. */
function indexTree(tree: TreeAccount[], unassigned: TreeProject[]) {
  type Place = Omit<ReportRow, 'day' | 'ms'>
  const byItem = new Map<string, Place>()
  const byTema = new Map<string, Place>()
  const visit = (project: TreeProject, accountId: string, accountName: string) => {
    const base = { accountId, accountName, projectId: project.id, projectName: project.name }
    const item = (it: Item, tema: Tema | null) =>
      byItem.set(it.id, {
        ...base,
        temaId: tema?.id ?? '',
        temaTitle: tema?.title ?? tr('Quick Items'),
        itemId: it.id,
        itemTitle: it.title,
      })
    for (const tema of project.temi) {
      byTema.set(tema.id, { ...base, temaId: tema.id, temaTitle: tema.title, itemId: '', itemTitle: '' })
      for (const it of tema.items) item(it, tema)
    }
    for (const it of project.looseItems) item(it, null)
  }
  for (const account of tree) {
    for (const project of account.projects) visit(project, account.id, account.name)
  }
  for (const project of unassigned) visit(project, '', tr('No account'))
  return { byItem, byTema }
}

export function TimelineView({
  tree,
  unassignedProjects = [],
  accountsEnabled = true,
  onOpenProject,
  onOpenItem,
  onOpenTema,
  onBack,
  backLabel = tr('Home'),
}: Props) {
  const [pref, setPref] = useState(loadTimeDashPref)
  const [anchor, setAnchor] = useState(() => new Date())
  const [path, setPath] = useState<Step[]>([])
  const [otherOpen, setOtherOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [timerTick, setTimerTick] = useState(0)
  const picker = useRef<HTMLInputElement>(null)

  useEffect(() => saveTimeDashPref(pref), [pref])

  // The timer is driven from the sidebar: reread the entries when it changes.
  useEffect(() => {
    const reload = () => setTimerTick((n) => n + 1)
    window.addEventListener('twice:timer-activity', reload)
    return () => window.removeEventListener('twice:timer-activity', reload)
  }, [])

  const group: TimeGroup = !accountsEnabled && pref.group === 'account' ? 'project' : pref.group
  const { start, end } = periodBounds(pref.period, anchor)
  const startMs = start.getTime()
  const endMs = end.getTime()

  const places = useMemo(() => indexTree(tree, unassignedProjects), [tree, unassignedProjects])

  const rows = useMemo(() => {
    void timerTick
    const now = Date.now()
    const out: ReportRow[] = []
    for (const entry of listTimeEntriesInRange(
      toStorageIso(new Date(startMs)),
      toStorageIso(new Date(endMs)),
    )) {
      const place = entry.item_id
        ? places.byItem.get(entry.item_id)
        : places.byTema.get(entry.tema_id ?? '')
      if (!place) continue
      const at = parseStoredDate(entry.started_at)
      out.push({
        ...place,
        day: at ? formatLocalDay(at) : entry.started_at.slice(0, 10),
        ms: timeEntryMs(entry, now),
      })
    }
    return out
  }, [places, startMs, endMs, timerTick])

  const level: ReportLevel = path.length ? (nextLevel(path[path.length - 1].level) ?? 'item') : group
  const shown = rowsInPath(rows, path)
  const total = shown.reduce((n, r) => n + r.ms, 0)
  const slices = toSlices(groupRows(shown, level), tr('Other'))
  const label = periodLabel(pref.period, start, end)

  const reset = () => {
    setOtherOpen(false)
    setNotice('')
  }
  const moveTo = (day: Date) => {
    setAnchor(day)
    reset()
  }
  const goTo = (next: Step[]) => {
    setPath(next)
    reset()
  }

  /** Down one level; an Item (or a Topic timer) opens its page. */
  const openGroup = (g: Group) => {
    if (level !== 'item') {
      goTo([...path, { level, id: g.id, name: g.name }])
      return
    }
    if (g.row.itemId) onOpenItem?.(g.row.itemId)
    else if (g.row.temaId) onOpenTema?.(g.row.temaId)
    else onOpenProject(g.row.projectId)
  }

  const copyReport = async () => {
    const lines = [
      `${tr('Time')} · ${label}${path.length ? ` · ${path.map((s) => s.name).join(' › ')}` : ''}`,
      `${tr('Total')}: ${formatTrackedDuration(total)}`,
      '',
      ...groupRows(shown, level).map(
        (g) =>
          `- ${g.name}: ${formatTrackedDuration(g.ms)} (${Math.round((g.ms * 100) / total)}%)`,
      ),
    ]
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setNotice(tr('Copied'))
    } catch {
      setNotice(tr('Could not copy'))
    }
  }

  const fileName = (extension: string) => {
    const last = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1)
    return `twice-${tr('time')}-${formatLocalDay(start)}_${formatLocalDay(last)}.${extension}`
  }

  /** Into Downloads on the desktop, as a browser download otherwise. */
  const save = async (name: string, content: string, type: string) => {
    try {
      if (isDesktopApp()) {
        setNotice(tr('Saved to {0}', await saveExportFile(name, content)))
        return
      }
      const url = URL.createObjectURL(new Blob([content], { type }))
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setNotice(err instanceof Error ? err.message : tr('Failed to save export file'))
    }
  }

  /** What is on screen, with every group listed (not gathered in “Other”). */
  const exportPdf = () => {
    const color = (i: number) => PDF_COLORS[Math.min(i, slices.length - 1)]
    const content = timePdf({
      title: `${tr('Time')} · ${label}`,
      subtitle: [tr('All'), ...path.map((s) => s.name)].join(' › ') +
        ` · ${tr(GROUPS.find((g) => g.id === level)?.label ?? 'Item')}`,
      total: `${tr('Total')}: ${formatTrackedDuration(total)}`,
      slices: slices.map((s, i) => ({ share: s.share, color: color(i) })),
      headers: [tr('Name'), tr('Duration'), '%'],
      rows: groupRows(shown, level).map((g, i) => ({
        name: g.name,
        time: formatTrackedDuration(g.ms),
        percent: Math.round((g.ms * 100) / total),
        color: color(i),
      })),
    })
    void save(fileName('pdf'), content, 'application/pdf')
  }

  const exportCsv = async () => {
    const content = toCsv(
      rows,
      [tr('Date'), tr('Account'), tr('Project'), tr('Topic'), tr('Item'), tr('Duration')],
      loadLanguagePref() === 'it' ? ';' : ',',
    )
    await save(fileName('csv'), content, 'text/csv;charset=utf-8')
  }

  const legendRow = (g: Group, color: string, percent: number) => (
    <button type="button" className="time-legend-row" onClick={() => openGroup(g)}>
      <span className="time-swatch" style={{ background: color }} aria-hidden />
      <span className="time-legend-name">{g.name}</span>
      <span className="time-legend-time">{formatTrackedDuration(g.ms)}</span>
      <span className="time-legend-percent">{percent}%</span>
    </button>
  )

  return (
    <div className="pane time-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav backLabel={backLabel} onBack={onBack} />
          <div className="page-title">
            <h1>{tr('Time')}</h1>
            <PageHelp page="time" />
          </div>
        </div>
      </header>

      <div className="time-period-row">
        <div className="timeline-mode-bar" role="tablist" aria-label={tr('Period')}>
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={pref.period === p.id}
              className={pref.period === p.id ? 'timeline-mode-btn active' : 'timeline-mode-btn'}
              onClick={() => {
                // Keep “today” in view when the range being left holds it.
                const now = new Date()
                if (now.getTime() >= startMs && now.getTime() < endMs) setAnchor(now)
                setPref({ ...pref, period: p.id })
                reset()
              }}
            >
              {tr(p.label)}
            </button>
          ))}
        </div>
        <div className="time-period-nav">
          <button
            type="button"
            className="ghost time-nav-btn"
            aria-label={tr('Previous')}
            onClick={() => moveTo(shiftPeriod(pref.period, anchor, -1))}
          >
            ‹
          </button>
          <span className="cal-month-pick">
            <button
              type="button"
              className="ghost time-period-label"
              title={tr('Choose a date')}
              onClick={() => picker.current?.showPicker()}
            >
              {label}
            </button>
            {/* Invisible: it only anchors the native picker under the label. */}
            <input
              ref={picker}
              type={pref.period === 'week' ? 'date' : 'month'}
              tabIndex={-1}
              aria-hidden
              value={formatLocalDay(start).slice(0, pref.period === 'week' ? 10 : 7)}
              onChange={(e) => {
                const [y, m, d] = e.target.value.split('-').map(Number)
                if (y && m) moveTo(new Date(y, m - 1, d || 1))
              }}
            />
          </span>
          <button
            type="button"
            className="ghost time-nav-btn"
            aria-label={tr('Next')}
            onClick={() => moveTo(shiftPeriod(pref.period, anchor, 1))}
          >
            ›
          </button>
          <button type="button" className="ghost small" onClick={() => moveTo(new Date())}>
            {tr('Today')}
          </button>
        </div>
      </div>

      <div className="time-total" aria-live="polite">
        <strong>{formatTrackedDuration(total)}</strong>
      </div>

      <div className="time-group-row">
        <div className="timeline-mode-bar" role="tablist" aria-label={tr('Group by')}>
          {GROUPS.filter((g) => accountsEnabled || g.id !== 'account').map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={group === g.id}
              className={group === g.id ? 'timeline-mode-btn active' : 'timeline-mode-btn'}
              onClick={() => {
                setPref({ ...pref, group: g.id })
                goTo([])
              }}
            >
              {tr(g.label)}
            </button>
          ))}
        </div>
        {path.length ? (
          <nav className="pane-crumbs" aria-label={tr('Breadcrumb')}>
            <button type="button" className="pane-crumb" onClick={() => goTo([])}>
              {tr('All')}
            </button>
            {path.map((step, i) => (
              <span key={step.id} className="pane-crumb-wrap">
                <span className="pane-crumb-sep" aria-hidden>
                  /
                </span>
                {i === path.length - 1 ? (
                  <span className="pane-crumb current">{step.name}</span>
                ) : (
                  <button type="button" className="pane-crumb" onClick={() => goTo(path.slice(0, i + 1))}>
                    {step.name}
                  </button>
                )}
              </span>
            ))}
          </nav>
        ) : null}
      </div>

      {slices.length === 0 ? (
        <p className="empty-hint">{tr('No tracked time in this period.')}</p>
      ) : (
        <div className="time-chart">
          <svg className="time-donut" viewBox="0 0 42 42" role="img" aria-label={tr('Time by share')}>
            {slices.map((s, i) => {
              const offset = slices.slice(0, i).reduce((n, before) => n + before.share, 0)
              return (
                <circle
                  key={s.id}
                  cx="21"
                  cy="21"
                  r="15.9155"
                  pathLength={100}
                  style={{ stroke: `var(--slice-${i + 1})` }}
                  strokeDasharray={`${s.share} ${100 - s.share}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 21 21)"
                  onClick={() => (s.group ? openGroup(s.group) : setOtherOpen(true))}
                >
                  <title>{`${s.name}: ${formatTrackedDuration(s.ms)} (${s.percent}%)`}</title>
                </circle>
              )
            })}
            <text x="21" y="22" textAnchor="middle">
              {formatTrackedDuration(total)}
            </text>
          </svg>

          <ul className="time-legend">
            {slices.map((s, i) => (
              <li key={s.id}>
                {s.group ? (
                  legendRow(s.group, `var(--slice-${i + 1})`, s.percent)
                ) : (
                  <>
                    <button
                      type="button"
                      className="time-legend-row"
                      aria-expanded={otherOpen}
                      onClick={() => setOtherOpen((v) => !v)}
                    >
                      <span className="time-swatch" style={{ background: `var(--slice-${i + 1})` }} aria-hidden />
                      <span className="time-legend-name">
                        {s.name} ({s.rest.length})
                      </span>
                      <span className="time-legend-time">{formatTrackedDuration(s.ms)}</span>
                      <span className="time-legend-percent">{s.percent}%</span>
                    </button>
                    {otherOpen ? (
                      <ul className="time-legend time-legend-rest">
                        {s.rest.map((g) => (
                          <li key={g.id}>
                            {legendRow(g, `var(--slice-${i + 1})`, Math.round((g.ms * 100) / total))}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="time-export">
        <button type="button" disabled={!shown.length} onClick={() => void copyReport()}>
          {tr('Copy report')}
        </button>
        <button type="button" disabled={!rows.length} onClick={() => void exportCsv()}>
          {tr('Export CSV')}
        </button>
        <button type="button" disabled={!shown.length} onClick={exportPdf}>
          {tr('Export PDF')}
        </button>
        {notice ? (
          <span className="muted small" role="status">
            {notice}
          </span>
        ) : null}
      </div>
    </div>
  )
}
