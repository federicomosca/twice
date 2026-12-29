import { useMemo, useState } from 'react'
import { useApp } from '../../app/AppContext'
import { listOfficeDaysBetween } from '../../db/officeDays'
import {
  datedEntries,
  entriesByDay,
  monthGrid,
  monthLabel,
  monthStart,
  officeMarkersByDay,
} from '../../lib/calendarMonth'
import { formatDate, formatLocalDay } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { CalendarEntryList } from './CalendarEntryList'
import { CalendarGrid } from './CalendarGrid'
import { CalendarOffice } from './CalendarOffice'
import { IconPlus } from '../common/KindIcons'
import { PageHelp } from '../common/PageHelp'
import { PaneBackNav } from '../common/PaneBackNav'
import { PeriodNav } from '../time/PeriodNav'

/** The dated Topics and Items and the office hours of a month. */
export function CalendarView() {
  const { tree, unassignedProjects, tick, create } = useApp()
  const today = formatLocalDay()
  const [month, setMonth] = useState(() => today.slice(0, 7))
  const [selectedDay, setSelectedDay] = useState<string | null>(null)

  const dated = useMemo(() => datedEntries(tree, unassignedProjects), [tree, unassignedProjects])
  const entries = useMemo(() => entriesByDay(dated), [dated])
  const days = useMemo(() => monthGrid(month), [month])
  const office = useMemo(() => {
    void tick
    // From the day before too: its leave time can fall on the first day shown.
    return officeMarkersByDay(listOfficeDaysBetween(monthStart(month, -1), days[41]))
  }, [month, days, tick])

  const showMonth = (value: string) => {
    setMonth(value.slice(0, 7))
    setSelectedDay(null)
  }

  const ofDay = selectedDay ? entries.get(selectedDay) : undefined
  const listed =
    ofDay ?? (selectedDay ? [] : dated.filter((e) => e.days.some((day) => day.startsWith(month))))

  return (
    <div className="pane calendar-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav />
          <div className="page-title">
            <h1>{tr('Calendar')}</h1>
            <PageHelp page="calendar" />
          </div>
        </div>
      </header>

      <div className="cal-period-row">
        <div className="time-period-nav">
          <PeriodNav
            label={monthLabel(month)}
            pickTitle={tr('Choose month')}
            previousLabel={tr('Previous month')}
            nextLabel={tr('Next month')}
            pick="month"
            value={month}
            onPick={showMonth}
            onMove={(delta) => showMonth(monthStart(month, delta))}
          />
        </div>
        <div className="cal-quick">
          <button
            type="button"
            className="ghost small"
            onClick={() => {
              showMonth(today)
              setSelectedDay(today)
            }}
          >{tr('Today')}</button>
        </div>
      </div>

      <CalendarGrid
        month={month}
        days={days}
        today={today}
        selectedDay={selectedDay}
        entries={entries}
        office={office}
        onSelect={(day) => setSelectedDay((prev) => (prev === day ? null : day))}
      />

      <section className="cal-day-list" aria-label={tr('Day details')}>
        <div className="cal-day-list-head">
          <strong>{selectedDay ? formatDate(selectedDay) : monthLabel(month)}</strong>
          {selectedDay ? (
            <div className="cal-day-head-actions">
              <button
                type="button"
                className="add-inline add-action"
                onClick={() => create({ type: 'topic', dueAt: selectedDay })}
              >
                <IconPlus className="kind-icon" />{tr('New Topic')}</button>
              <button
                type="button"
                className="add-inline add-action"
                onClick={() => create({ type: 'item', dueAt: selectedDay })}
              >
                <IconPlus className="kind-icon" />{tr('New Item')}</button>
              <button type="button" className="linkish" onClick={() => setSelectedDay(null)}>
                {tr('Clear')}
              </button>
            </div>
          ) : null}
        </div>

        {selectedDay ? (
          <CalendarOffice
            day={selectedDay}
            markers={office.get(selectedDay) ?? []}
            onMoved={setSelectedDay}
          />
        ) : null}

        {listed.length === 0 ? (
          <p className="empty-hint">
            {selectedDay
              ? tr('No Topics or Items dated on this day.')
              : tr('No Topics or Items with dates in this month.')}
          </p>
        ) : (
          <CalendarEntryList entries={listed} />
        )}
      </section>
    </div>
  )
}
