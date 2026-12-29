import { useMemo, useState } from 'react'
import { useApp } from '../../app/AppContext'
import { usePref } from '../../hooks/usePref'
import { useTimerChanges } from '../../hooks/useTimer'
import { timeDashPref, type TimeGroup, type TimePeriod } from '../../lib/appPrefs'
import { formatTrackedDuration } from '../../lib/duration'
import { formatLocalDay } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { periodAround, periodLabel } from '../../lib/timePeriod'
import {
  groupRows,
  nextLevel,
  rowsInPath,
  toSlices,
  type Group,
  type ReportLevel,
  type Step,
} from '../../lib/timeReport'
import { trackedRows } from '../../lib/timeRows'
import { PageHelp } from '../common/PageHelp'
import { PaneBackNav } from '../common/PaneBackNav'
import { PeriodNav } from './PeriodNav'
import { TimeChart } from './TimeChart'
import { TimeExport } from './TimeExport'

const PERIODS: { id: TimePeriod; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
]

const GROUPS: { id: TimeGroup; label: string }[] = [
  { id: 'account', label: 'Account' },
  { id: 'project', label: 'Project' },
  { id: 'topic', label: 'Topic' },
]

/** The Time page: where the tracked time of a period went. */
export function TimelineView() {
  const { tree, unassignedProjects, open } = useApp()
  const [{ period, group }, setPref] = usePref(timeDashPref)
  const [anchor, setAnchor] = useState(() => new Date())
  const [path, setPath] = useState<Step[]>([])

  const range = periodAround(period, anchor)
  const start = range.start.getTime()
  const timerChanges = useTimerChanges()
  const rows = useMemo(() => {
    void timerChanges
    return trackedRows(tree, unassignedProjects, periodAround(period, new Date(start)))
  }, [tree, unassignedProjects, period, start, timerChanges])

  const level: ReportLevel = path.length ? (nextLevel(path[path.length - 1].level) ?? 'item') : group
  const shown = rowsInPath(rows, path)
  const total = shown.reduce((n, r) => n + r.ms, 0)
  const slices = toSlices(groupRows(shown, level), tr('Other'))
  const label = periodLabel(period, range)
  // What the chart says changed: “Other” closes and the last notice goes.
  const view = [period, start, group, ...path.map((step) => step.id)].join()

  /** Down one level; an Item (or a Topic timer) opens its page. */
  const openGroup = (g: Group) => {
    if (level !== 'item') setPath([...path, { level, id: g.id, name: g.name }])
    else if (g.row.itemId) open({ kind: 'item', id: g.row.itemId })
    else if (g.row.topicId) open({ kind: 'topic', id: g.row.topicId })
    else open({ kind: 'project', id: g.row.projectId })
  }

  return (
    <div className="pane time-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav />
          <div className="page-title">
            <h1>{tr('Time')}</h1>
            <PageHelp page="time" />
          </div>
        </div>
      </header>

      <div className="time-period-row">
        <ModeBar
          label={tr('Period')}
          modes={PERIODS}
          current={period}
          onPick={(id) => {
            // Keep “today” in view when the range being left holds it.
            const now = new Date()
            if (now >= range.start && now < range.end) setAnchor(now)
            setPref({ period: id, group })
          }}
        />
        <div className="time-period-nav">
          <PeriodNav
            label={label}
            pickTitle={tr('Choose a date')}
            previousLabel={tr('Previous')}
            nextLabel={tr('Next')}
            pick={period === 'week' ? 'date' : 'month'}
            value={formatLocalDay(range.start).slice(0, period === 'week' ? 10 : 7)}
            onPick={(value) => {
              const [y, m, d = 1] = value.split('-').map(Number)
              setAnchor(new Date(y, m - 1, d))
            }}
            onMove={(delta) => setAnchor(periodAround(period, anchor, delta).start)}
          />
          <button type="button" className="ghost small" onClick={() => setAnchor(new Date())}>
            {tr('Today')}
          </button>
        </div>
      </div>

      <div className="time-total" aria-live="polite">
        <strong>{formatTrackedDuration(total)}</strong>
      </div>

      <div className="time-group-row">
        <ModeBar
          label={tr('Group by')}
          modes={GROUPS}
          current={group}
          onPick={(id) => {
            setPref({ period, group: id })
            setPath([])
          }}
        />
        {path.length ? (
          <nav className="pane-crumbs" aria-label={tr('Breadcrumb')}>
            <button type="button" className="pane-crumb" onClick={() => setPath([])}>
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
                  <button
                    type="button"
                    className="pane-crumb"
                    onClick={() => setPath(path.slice(0, i + 1))}
                  >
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
        <TimeChart key={view} slices={slices} total={total} onOpen={openGroup} />
      )}

      <TimeExport
        key={`export ${view}`}
        range={range}
        label={label}
        rows={rows}
        shown={shown}
        slices={slices}
        level={level}
        levelName={tr(GROUPS.find((g) => g.id === level)?.label ?? 'Item')}
        path={path.map((step) => step.name)}
      />
    </div>
  )
}

function ModeBar<Id extends string>(props: {
  label: string
  modes: { id: Id; label: string }[]
  current: Id
  onPick: (id: Id) => void
}) {
  return (
    <div className="timeline-mode-bar" role="tablist" aria-label={props.label}>
      {props.modes.map((mode) => (
        <button
          key={mode.id}
          type="button"
          role="tab"
          aria-selected={props.current === mode.id}
          className={props.current === mode.id ? 'timeline-mode-btn active' : 'timeline-mode-btn'}
          onClick={() => props.onPick(mode.id)}
        >
          {tr(mode.label)}
        </button>
      ))}
    </div>
  )
}
