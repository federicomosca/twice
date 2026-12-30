import { useMemo, useState } from 'react'
import { useApp } from '../../app/AppContext'
import { listAppointments } from '../../db/appointments'
import { listOfficeDaysBetween } from '../../db/officeDays'
import { getVaultEntityConfig } from '../../db/vaultConfig'
import { listOccurrences } from '../../lib/appointments'
import {
  dueEntries,
  entriesBetween,
  monthGrid,
  monthLabel,
  monthStart,
  officeMarkersByDay,
} from '../../lib/calendarMonth'
import { formatDate, formatLocalDay } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { AppointmentDialog } from './AppointmentDialog'
import { AppointmentList } from './AppointmentList'
import { CalendarEntryList } from './CalendarEntryList'
import { CalendarGrid } from './CalendarGrid'
import { CalendarOffice } from './CalendarOffice'
import { PeriodNav } from '../time/PeriodNav'
import { PageHeader } from '../common/PageHeader'
import { AddButton } from '../common/AddButton'

/** What is due, the appointments and the office hours of a month. */
export function CalendarView() {
  const { tree, tick } = useApp()
  const today = formatLocalDay()
  const [month, setMonth] = useState(() => today.slice(0, 7))
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  /** The day of the appointment being added. */
  const [addingOn, setAddingOn] = useState<string | null>(null)

  const topicDates = getVaultEntityConfig().topic_due_dates
  const entries = useMemo(() => dueEntries(tree, topicDates), [tree, topicDates])
  const byDay = useMemo(() => Map.groupBy(entries, ({ due }) => due), [entries])
  const days = useMemo(() => monthGrid(month), [month])
  const appointments = useMemo(() => {
    void tick
    return Map.groupBy(listOccurrences(listAppointments(), days[0], days[41]), ({ day }) => day)
  }, [days, tick])
  const office = useMemo(() => {
    void tick
    // From the day before too: its leave time can fall on the first day shown.
    return officeMarkersByDay(listOfficeDaysBetween(monthStart(month, -1), days[41]))
  }, [month, days, tick])

  const showMonth = (value: string) => {
    setMonth(value.slice(0, 7))
    setSelectedDay(null)
  }

  const ofDay = (selectedDay && appointments.get(selectedDay)) || []
  const listed = entriesBetween(
    entries,
    selectedDay ?? `${month}-01`,
    selectedDay ?? `${month}-31`,
  )

  return (
    <div className="pane">
      <PageHeader title={tr('Calendar')} help="calendar" />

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
          <AddButton onClick={() => setAddingOn(selectedDay ?? today)}>{tr('New appointment')}</AddButton>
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
        entries={byDay}
        appointments={appointments}
        office={office}
        onAdd={setAddingOn}
        onSelect={(day) => setSelectedDay((prev) => (prev === day ? null : day))}
      />

      <section className="cal-day-list" aria-label={tr('Day details')}>
        <div className="cal-day-list-head">
          <strong>{selectedDay ? formatDate(selectedDay) : monthLabel(month)}</strong>
          {selectedDay ? (
            <div className="cal-day-head-actions">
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

        {ofDay.length > 0 ? <AppointmentList occurrences={ofDay} /> : null}

        {listed.length > 0 ? (
          <CalendarEntryList entries={listed} />
        ) : ofDay.length > 0 ? null : (
          <p className="empty-hint">
            {selectedDay
              ? tr('Nothing due or in progress on this day.')
              : tr('Nothing due or in progress in this month.')}
          </p>
        )}
      </section>

      {addingOn ? (
        <AppointmentDialog
          occurrence={{ day: addingOn, appointment: null }}
          onClose={() => setAddingOn(null)}
          onSaved={(day) => {
            showMonth(day)
            setSelectedDay(day)
          }}
        />
      ) : null}
    </div>
  )
}
