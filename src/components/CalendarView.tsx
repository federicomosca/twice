import { useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  deleteOfficeDay,
  getOfficeDay,
  listOfficeDaysBetween,
  upsertOfficeArrival,
} from '../db/officeDays'
import type {
  Item,
  ItemPriority,
  OfficeDay,
  TreeAccount,
  TreeProject,
} from '../db/types'
import {
  dayOfLocalDateTime,
  defaultOfficeArrival,
  expectedLeaveAt,
  formatClock,
  formatOfficeDateTime,
} from '../lib/officeArrival'
import {
  formatDate,
  formatLocalDay,
  monthAbbr,
} from '../lib/formatDate'
import { isTemaListPriorityActive } from '../lib/itemStatus'
import { getWorkspaceEntityConfig } from '../db/vaultConfig'
import { calendarDaysOf } from '../lib/calendarDates'
import { IconItem, IconPlus, IconTema } from './KindIcons'
import { ListPriorityMark } from './PriorityMark'
import { OfficeArrivalDialog } from './OfficeArrivalDialog'
import { StatusMark } from './StatusMark'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'
import { PaneBackNav } from './PaneBackNav'

type Props = {
  tree: TreeAccount[]
  unassignedProjects?: TreeProject[]
  /** Bump from App after mutations so office markers refresh. */
  tick?: number
  onOpenTema: (id: string) => void
  onOpenItem: (id: string) => void
  onCreateTema: (day: string) => void
  onCreateItem: (day: string) => void
  onChanged?: () => void
  onBack: () => void
  backLabel?: string
}

type CalendarEntry = {
  kind: 'tema' | 'item'
  id: string
  title: string
  start_date: string | null
  due_at: string | null
  status?: Item['status']
  priority: ItemPriority
  projectName: string
  accountName: string
  accountColor: string
  /** Child items — Tema list priority badge. */
  childItems?: Item[]
}

type DayMarker = {
  kind: 'arrival' | 'leave'
  officeDay: OfficeDay
  at: string
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

function monthAnchor(ymd: string): string {
  return `${ymd.slice(0, 7)}-01`
}

function shiftMonth(anchor: string, delta: number): string {
  const d = parseYmd(monthAnchor(anchor))
  d.setMonth(d.getMonth() + delta)
  return formatLocalDay(d).slice(0, 8) + '01'
}

function monthLabel(anchor: string): string {
  const d = parseYmd(monthAnchor(anchor))
  const mon = monthAbbr(d.getMonth())
  return `${d.getFullYear()} ${mon}`
}

function shiftDay(ymd: string, delta: number): string {
  const d = parseYmd(ymd)
  d.setDate(d.getDate() + delta)
  return formatLocalDay(d)
}

function lastDayOfMonth(anchor: string): string {
  const d = parseYmd(monthAnchor(anchor))
  d.setMonth(d.getMonth() + 1)
  d.setDate(0)
  return formatLocalDay(d)
}

/** Monday-first month grid cells (local dates). */
function buildMonthCells(anchor: string): Array<{
  key: string
  day: string
  label: string
  muted: boolean
}> {
  const start = parseYmd(monthAnchor(anchor))
  const year = start.getFullYear()
  const month = start.getMonth()
  const firstDow = (start.getDay() + 6) % 7 // Mon=0
  const gridStart = new Date(year, month, 1 - firstDow)
  const cells: Array<{ key: string; day: string; label: string; muted: boolean }> =
    []
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart)
    d.setDate(gridStart.getDate() + i)
    const day = formatLocalDay(d)
    cells.push({
      key: day,
      day,
      label: String(d.getDate()),
      muted: d.getMonth() !== month,
    })
  }
  return cells
}

function pushProjectEntries(
  out: CalendarEntry[],
  project: TreeProject,
  accountName: string,
  accountColor: string,
) {
  const meta = {
    projectName: project.name,
    accountName,
    accountColor,
  }
  for (const tema of project.temi) {
    if (calendarDaysOf(tema.start_date, tema.due_at).length > 0) {
      out.push({
        kind: 'tema',
        id: tema.id,
        title: tema.title,
        start_date: tema.start_date,
        due_at: tema.due_at,
        priority: tema.priority,
        childItems: tema.items,
        ...meta,
      })
    }
    for (const item of tema.items) {
      if (calendarDaysOf(item.start_date, item.due_at).length > 0) {
        out.push({
          kind: 'item',
          id: item.id,
          title: item.title,
          start_date: item.start_date,
          due_at: item.due_at,
          status: item.status,
          priority: item.priority,
          ...meta,
        })
      }
    }
  }
  for (const item of project.looseItems) {
    if (calendarDaysOf(item.start_date, item.due_at).length > 0) {
      out.push({
        kind: 'item',
        id: item.id,
        title: item.title,
        start_date: item.start_date,
        due_at: item.due_at,
        status: item.status,
        priority: item.priority,
        ...meta,
      })
    }
  }
}

function datedEntries(
  tree: TreeAccount[],
  unassigned: TreeProject[] = [],
): CalendarEntry[] {
  const out: CalendarEntry[] = []
  for (const account of tree) {
    for (const project of account.projects) {
      pushProjectEntries(out, project, account.name, account.color)
    }
  }
  for (const project of unassigned) {
    pushProjectEntries(out, project, '', '#5c6b7a')
  }
  return out.sort((a, b) => {
    const aKey = a.due_at ?? a.start_date ?? ''
    const bKey = b.due_at ?? b.start_date ?? ''
    const byDue = aKey.localeCompare(bKey)
    if (byDue !== 0) return byDue
    if (a.kind !== b.kind) return a.kind === 'tema' ? -1 : 1
    return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
  })
}

function entryDateLabel(entry: CalendarEntry): string {
  const days = calendarDaysOf(entry.start_date, entry.due_at)
  if (days.length === 0) return ''
  if (days.length === 1) return formatDate(days[0])
  return `${formatDate(days[0])} – ${formatDate(days[1])}`
}

function markersByDay(officeDays: OfficeDay[]): Map<string, DayMarker[]> {
  const map = new Map<string, DayMarker[]>()
  const push = (day: string, marker: DayMarker) => {
    const list = map.get(day) ?? []
    list.push(marker)
    map.set(day, list)
  }
  for (const office of officeDays) {
    const leaveAt = expectedLeaveAt(
      office.arrived_at,
      office.leave_minutes ?? undefined,
    )
    push(office.day, {
      kind: 'arrival',
      officeDay: office,
      at: office.arrived_at,
    })
    push(dayOfLocalDateTime(leaveAt), {
      kind: 'leave',
      officeDay: office,
      at: leaveAt,
    })
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.at.localeCompare(b.at))
  }
  return map
}

export function CalendarView({
  tree,
  unassignedProjects = [],
  tick = 0,
  onOpenTema,
  onOpenItem,
  onCreateTema,
  onCreateItem,
  onChanged,
  onBack,
  backLabel = tr('Home'),
}: Props) {
  const today = formatLocalDay()
  const [anchor, setAnchor] = useState(() => monthAnchor(today))
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const monthInput = useRef<HTMLInputElement>(null)

  const dated = useMemo(
    () => datedEntries(tree, unassignedProjects),
    [tree, unassignedProjects],
  )
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>()
    for (const entry of dated) {
      for (const day of calendarDaysOf(entry.start_date, entry.due_at)) {
        const list = map.get(day) ?? []
        list.push(entry)
        map.set(day, list)
      }
    }
    return map
  }, [dated])

  const officeDays = useMemo(() => {
    void tick
    const from = shiftDay(monthAnchor(anchor), -1)
    const to = lastDayOfMonth(anchor)
    return listOfficeDaysBetween(from, to)
  }, [anchor, tick])

  const officeByDay = useMemo(() => markersByDay(officeDays), [officeDays])

  const cells = useMemo(() => buildMonthCells(anchor), [anchor])
  const monthPrefix = anchor.slice(0, 7)
  const monthDated = dated.filter((entry) =>
    calendarDaysOf(entry.start_date, entry.due_at).some((d) =>
      d.startsWith(monthPrefix),
    ),
  )
  const dayList =
    selectedDay && byDay.get(selectedDay)
      ? byDay.get(selectedDay)!
      : monthDated

  const selectedOffice = selectedDay ? getOfficeDay(selectedDay) : null
  const selectedMarkers = selectedDay
    ? (officeByDay.get(selectedDay) ?? [])
    : []
  const selectedLeave = selectedOffice
    ? expectedLeaveAt(
        selectedOffice.arrived_at,
        selectedOffice.leave_minutes ?? undefined,
      )
    : null

  return (
    <div className="pane calendar-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav backLabel={backLabel} onBack={onBack} />
          <div className="page-title">
            <h1>{tr('Calendar')}</h1>
            <PageHelp page="calendar" />
          </div>
        </div>
      </header>

      <div className="cal-period-row">
        <div className="time-period-nav">
          <button
            type="button"
            className="ghost time-nav-btn"
            aria-label={tr('Previous month')}
            onClick={() => {
              setAnchor(shiftMonth(anchor, -1))
              setSelectedDay(null)
            }}
          >
            ‹
          </button>
          <span className="cal-month-pick">
            <button
              type="button"
              className="ghost time-period-label"
              title={tr('Choose month')}
              onClick={() => monthInput.current?.showPicker()}
            >
              {monthLabel(anchor)}
            </button>
            {/* Invisible: it only anchors the native picker under the label. */}
            <input
              ref={monthInput}
              type="month"
              tabIndex={-1}
              aria-hidden
              value={anchor.slice(0, 7)}
              onChange={(e) => {
                if (e.target.value) {
                  setAnchor(`${e.target.value}-01`)
                  setSelectedDay(null)
                }
              }}
            />
          </span>
          <button
            type="button"
            className="ghost time-nav-btn"
            aria-label={tr('Next month')}
            onClick={() => {
              setAnchor(shiftMonth(anchor, 1))
              setSelectedDay(null)
            }}
          >
            ›
          </button>
        </div>
        <div className="cal-quick">
          <button
            type="button"
            className="ghost small"
            onClick={() => {
              setAnchor(monthAnchor(today))
              setSelectedDay(today)
            }}
          >{tr('Today')}</button>
        </div>
      </div>

      <div className="cal-grid-head" aria-hidden>
        {WEEKDAYS.map((d) => (
          <span key={d} className="cal-grid-head-cell">
            {tr(d)}
          </span>
        ))}
      </div>
      <div className="cal-grid" role="grid" aria-label={tr('Calendar')}>
        {cells.map((cell) => {
          const list = byDay.get(cell.day) ?? []
          const markers = officeByDay.get(cell.day) ?? []
          const isToday = cell.day === today
          const isSelected = cell.day === selectedDay
          const hasContent = list.length > 0 || markers.length > 0
          return (
            <button
              key={cell.key}
              type="button"
              role="gridcell"
              className={`cal-cell${cell.muted ? ' muted-cell' : ''}${isToday ? ' is-today' : ''}${isSelected ? ' active' : ''}${list.length ? ' has-temi' : ''}${markers.length ? ' has-office' : ''}`}
              onClick={() =>
                setSelectedDay((prev) => (prev === cell.day ? null : cell.day))
              }
              aria-label={
                hasContent
                  ? tr('{0}, {1} dated{2}', formatDate(cell.day), list.length, markers.length ? tr(', office {0}', markers.map((m) => m.kind).join(' ')) : '')
                  : formatDate(cell.day)
              }
            >
              <span className="cal-cell-day">{cell.label}</span>
              {markers.length > 0 ? (
                <ul className="cal-cell-office">
                  {markers.map((m) => (
                    <li key={`${m.kind}-${m.officeDay.day}`}>
                      <span className={`cal-office-tag ${m.kind}`}>
                        {m.kind === 'arrival' ? tr('In') : tr('Out')}{' '}
                        {formatClock(m.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {list.length > 0 ? (
                <ul className="cal-cell-temi">
                  {list.slice(0, 3).map((entry) => (
                    <li
                      key={`${entry.kind}-${entry.id}`}
                      style={
                        {
                          ['--account-color']: entry.accountColor,
                        } as CSSProperties
                      }
                      title={`${entry.title} · ${entry.accountName}`}
                    >
                      <span className="cal-dot" aria-hidden />
                      {entry.kind === 'tema' ? (
                        <ListPriorityMark
                          priority={entry.priority}
                          enabled={getWorkspaceEntityConfig().tema_priority}
                          active={isTemaListPriorityActive(
                            entry.childItems ?? [],
                          )}
                        />
                      ) : (
                        <IconItem
                          className="kind-icon"
                          status={entry.status ?? 'todo'}
                        />
                      )}
                      <span className="cal-cell-title">{entry.title}</span>
                    </li>
                  ))}
                  {list.length > 3 ? (
                    <li className="cal-more muted small">+{list.length - 3}</li>
                  ) : null}
                </ul>
              ) : markers.length === 0 ? (
                <span className="cal-cell-empty" />
              ) : null}
            </button>
          )
        })}
      </div>

      <section className="cal-day-list" aria-label={tr('Day details')}>
        <div className="cal-day-list-head">
          <strong>
            {selectedDay
              ? formatDate(selectedDay)
              : monthLabel(anchor)}
          </strong>
          {selectedDay ? (
            <div className="cal-day-head-actions">
              <button
                type="button"
                className="add-inline add-action"
                onClick={() => onCreateTema(selectedDay)}
              >
                <IconPlus className="kind-icon" />{tr('New Topic')}</button>
              <button
                type="button"
                className="add-inline add-action"
                onClick={() => onCreateItem(selectedDay)}
              >
                <IconPlus className="kind-icon" />{tr('New Item')}</button>
              <button
                type="button"
                className="linkish"
                onClick={() => setSelectedDay(null)}
              >{tr('Clear')}</button>
            </div>
          ) : null}
        </div>

        {selectedDay ? (
          <div className="cal-office-panel">
            <div className="cal-office-row">
              <strong>{tr('Office')}</strong>
              <div className="cal-office-actions">
                {selectedOffice ? (
                  <>
                    <button
                      type="button"
                      className="ghost small"
                      onClick={() => setEditOpen(true)}
                    >{tr('Edit arrival')}</button>
                    <button
                      type="button"
                      className="ghost small"
                      onClick={() => {
                        deleteOfficeDay(selectedOffice.day)
                        onChanged?.()
                      }}
                    >{tr('Clear')}</button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => setEditOpen(true)}
                  >{tr('Set arrival')}</button>
                )}
              </div>
            </div>
            {selectedOffice ? (
              <ul className="cal-office-detail">
                <li>
                  <span className="cal-office-tag arrival">{tr('Arrival')}</span>
                  <span>{formatOfficeDateTime(selectedOffice.arrived_at)}</span>
                </li>
                {selectedLeave ? (
                  <li>
                    <span className="cal-office-tag leave">{tr('Expected leave')}</span>
                    <span>{formatOfficeDateTime(selectedLeave)}</span>
                    {dayOfLocalDateTime(selectedLeave) !== selectedDay ? (
                      <span className="muted small">
                        ({dayOfLocalDateTime(selectedLeave)})
                      </span>
                    ) : null}
                  </li>
                ) : null}
              </ul>
            ) : selectedMarkers.length > 0 ? (
              <ul className="cal-office-detail">
                {selectedMarkers.map((m) => (
                  <li key={`${m.kind}-${m.officeDay.day}`}>
                    <span className={`cal-office-tag ${m.kind}`}>
                      {m.kind === 'arrival' ? tr('Arrival') : tr('Expected leave')}
                    </span>
                    <span>{formatOfficeDateTime(m.at)}</span>
                    {m.kind === 'leave' && m.officeDay.day !== selectedDay ? (
                      <span className="muted small">{tr('(from ')}{m.officeDay.day})
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">{tr('No office arrival for this day.')}</p>
            )}
          </div>
        ) : null}

        {dayList.length === 0 ? (
          <p className="empty-hint">
            {selectedDay
              ? tr('No Topics or Items dated on this day.')
              : tr('No Topics or Items with dates in this month.')}
          </p>
        ) : (
          <ul className="moc-items flat cal-tema-list">
            {dayList.map((entry) => (
              <li key={`${entry.kind}-${entry.id}`}>
                <button
                  type="button"
                  onClick={() =>
                    entry.kind === 'tema'
                      ? onOpenTema(entry.id)
                      : onOpenItem(entry.id)
                  }
                  style={
                    {
                      ['--account-color']: entry.accountColor,
                    } as CSSProperties
                  }
                >
                  <span
                    className="cal-account-dot"
                    style={{ background: entry.accountColor }}
                    aria-hidden
                  />
                  {entry.kind === 'tema' ? (
                    <IconTema className="kind-icon" />
                  ) : (
                    <IconItem
                      className="kind-icon"
                      status={entry.status ?? 'todo'}
                    />
                  )}
                  {entry.kind === 'tema' ? (
                    <ListPriorityMark
                      priority={entry.priority}
                      enabled={getWorkspaceEntityConfig().tema_priority}
                      active={isTemaListPriorityActive(entry.childItems ?? [])}
                    />
                  ) : (
                    <StatusMark
                      status={entry.status ?? 'todo'}
                    />
                  )}
                  <span className="timeline-bucket">
                    <strong>{entry.title}</strong>
                    <span className="muted small">
                      {entryDateLabel(entry)} · {entry.accountName}{' '}
                      · {entry.projectName}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editOpen && selectedDay ? (
        <OfficeArrivalDialog
          title={selectedOffice ? tr('Edit office arrival') : tr('Set office arrival')}
          confirmLabel={tr('Save')}
          initialArrivedAt={
            selectedOffice?.arrived_at ??
            `${selectedDay}T${defaultOfficeArrival().slice(11)}`
          }
          initialMinutes={selectedOffice?.leave_minutes}
          onCancel={() => setEditOpen(false)}
          onConfirm={(arrivedAt, leaveMinutes) => {
            const prevDay = selectedOffice?.day
            const nextDay = dayOfLocalDateTime(arrivedAt)
            upsertOfficeArrival(arrivedAt, leaveMinutes)
            if (prevDay && prevDay !== nextDay) {
              deleteOfficeDay(prevDay)
            }
            setEditOpen(false)
            setSelectedDay(nextDay)
            onChanged?.()
          }}
        />
      ) : null}
    </div>
  )
}
