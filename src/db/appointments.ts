/** Appointments: what is on the Calendar without being work to do. */
import { hasDays, timeRange } from '../lib/appointments'
import { daysAfter, daysBetween } from '../lib/today'
import { createItem } from './items'
import { addEntityLink } from './links'
import { allRows, deleteRow, insertRow, nowIso, updateRow } from './rows'
import { updateTopic } from './topics'
import type { Appointment, Item } from './types'

/** With the name of its project and the colour of its account. */
export type ShownAppointment = Appointment & { projectName: string | null; accountColor: string | null }

export function listAppointments(): ShownAppointment[] {
  return allRows(`
    SELECT appointments.*, projects.name AS projectName, accounts.color AS accountColor
    FROM appointments
    LEFT JOIN projects ON projects.id = appointments.project_id
    LEFT JOIN accounts ON accounts.id = projects.account_id`)
}

/** What the user writes of an appointment. */
export type AppointmentDraft = Omit<Appointment, 'id' | 'skipped_days'>

export function createAppointment(draft: AppointmentDraft): string {
  const now = nowIso()
  return insertRow('appointments', { ...draft, title: draft.title.trim(), created_at: now, updated_at: now })
}

/** The appointment, or the whole series, as it is once `draft` is saved from its `day`. */
export function changedSeries(appointment: Appointment, day: string, draft: AppointmentDraft): Appointment {
  // Moved from one of its days, the series moves by as much.
  const moved = daysBetween(day, draft.day)
  const { skipped_days } = appointment
  return {
    ...appointment,
    ...draft,
    title: draft.title.trim(),
    day: daysAfter(appointment.day, moved),
    skipped_days: skipped_days && skipped_days.split(' ').map((d) => daysAfter(d, moved)).join(' '),
  }
}

export function updateAppointment(appointment: Appointment, day: string, draft: AppointmentDraft): void {
  const { id, project_id, title, notes, url, day: first, start_time, end_time, repeat, repeat_until, skipped_days } =
    changedSeries(appointment, day, draft)
  updateRow('appointments', id, {
    project_id, title, notes, url, day: first, start_time, end_time, repeat, repeat_until, skipped_days,
    updated_at: nowIso(),
  })
}

/** Change it on one day of its series: there it becomes an appointment of its own. */
export function updateOneDay(appointment: Appointment, day: string, draft: AppointmentDraft): void {
  deleteOneDay(appointment, day)
  createAppointment({ ...draft, repeat: null, repeat_until: null })
}

export const deleteAppointment = (id: string) => deleteRow('appointments', id)

/** Take it away from a day: the rest of its series, if it has one, stays. */
export function deleteOneDay(appointment: Appointment, day: string): void {
  const skipped_days = `${appointment.skipped_days} ${day}`.trim()
  if (!appointment.repeat || !hasDays({ ...appointment, skipped_days })) deleteAppointment(appointment.id)
  else updateRow('appointments', appointment.id, { skipped_days, updated_at: nowIso() })
}

/** Where the Item goes, and whether its Topic, due earlier, is moved to the same day. */
type NewPlace = Pick<Item, 'project_id' | 'topic_id' | 'title'> & { moveTopic: boolean }

/** Make an Item, due when `draft` says, in place of the appointment on that day. */
export function turnIntoItem(
  appointment: Appointment,
  day: string,
  draft: AppointmentDraft,
  { moveTopic, ...place }: NewPlace,
): Item {
  // The day only, so that the Topic leaves room for the whole of it.
  if (moveTopic && place.topic_id) updateTopic(place.topic_id, { due_at: draft.day })
  const item = createItem({
    ...place,
    due_at: draft.start_time ? `${draft.day}T${draft.start_time}` : draft.day,
    // An Item has no end time: it is kept in its notes.
    body: [draft.end_time && timeRange(draft), draft.notes].filter(Boolean).join('\n\n'),
  })
  if (draft.url.trim()) addEntityLink({ kind: 'item', id: item.id }, 'url', draft.url.trim())
  deleteOneDay(appointment, day)
  return item
}
