import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  type AppointmentDraft,
  changedSeries,
  createAppointment,
  deleteAppointment,
  deleteOneDay,
  updateAppointment,
  updateOneDay,
} from '../../db/appointments'
import { getProject } from '../../db/projects'
import type { Repeat } from '../../db/types'
import { REPEATS, hasDays, type Occurrence } from '../../lib/appointments'
import { formatDate } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { treeProjects } from '../../lib/tree'
import { ErrorText } from '../common/ErrorText'
import { Choice } from '../dialogs/Choice'
import { Dialog } from '../dialogs/Dialog'
import { OpenUrlButton } from './OpenUrlButton'
import { TurnIntoItemDialog } from './TurnIntoItemDialog'

const NEW = {
  project_id: null,
  title: '',
  notes: '',
  url: '',
  start_time: null,
  end_time: null,
  repeat: null,
  repeat_until: null,
}

type Props = {
  /** The one to change, on the day it was opened from; or the day of a new one. */
  occurrence: Occurrence | { day: string; appointment: null }
  onClose: () => void
  /** Saved on this day. */
  onSaved?: (day: string) => void
}

/** A new appointment, or one to change, delete or turn into an Item. */
export function AppointmentDialog({ occurrence: { day, appointment }, onClose, onSaved }: Props) {
  const { tree, refresh, askDelete } = useApp()
  const [draft, setDraft] = useState<AppointmentDraft>(() => {
    if (!appointment) return { ...NEW, day }
    const { project_id, title, notes, url, start_time, end_time, repeat, repeat_until } = appointment
    return { project_id, title, notes, url, start_time, end_time, repeat, repeat_until, day }
  })
  const [turning, setTurning] = useState(false)
  // One of a series: the changes are for its day only, unless told otherwise.
  const inSeries = Boolean(appointment?.repeat)
  const [scope, setScope] = useState<'day' | 'series'>('day')
  const onlyDay = inSeries && scope === 'day'
  const change = (patch: Partial<AppointmentDraft>) => setDraft({ ...draft, ...patch })

  const { start_time, end_time } = draft
  const endsBefore = Boolean(start_time && end_time && end_time <= start_time)
  const saved = appointment && draft.day ? changedSeries(appointment, day, draft) : { ...draft, skipped_days: '' }
  const never = Boolean(draft.day) && !onlyDay && !hasDays(saved)

  const projects = treeProjects(tree).map(({ project }) => ({ id: project.id, title: project.name }))
  // An archived project is not in the tree.
  if (draft.project_id && !projects.some(({ id }) => id === draft.project_id)) {
    projects.push({ id: draft.project_id, title: getProject(draft.project_id)?.name ?? '' })
  }

  const save = () => {
    if (!appointment) createAppointment(draft)
    else if (onlyDay) updateOneDay(appointment, day, draft)
    else updateAppointment(appointment, day, draft)
    refresh()
    onClose()
    onSaved?.(draft.day)
  }

  if (turning && appointment) {
    return (
      <TurnIntoItemDialog
        occurrence={{ day, appointment }}
        draft={draft}
        onBack={() => setTurning(false)}
        onDone={onClose}
      />
    )
  }

  const ready = Boolean(draft.title.trim() && draft.day) && !endsBefore && !never
  return (
    <Dialog
      className="appointment-dialog"
      title={appointment ? tr('Edit appointment') : tr('New appointment')}
      closeOnClickOutside={false}
      onClose={onClose}
      confirmLabel={tr('Save')}
      canConfirm={ready}
      onSubmit={save}
    >
      {inSeries ? (
        <Choice
          label={tr('Change')}
          value={scope}
          options={[
            { id: 'day', title: tr('Only {0}', formatDate(day)) },
            { id: 'series', title: tr('The whole series') },
          ]}
          onChange={(id) => setScope(id === 'series' ? 'series' : 'day')}
        />
      ) : null}
      <label>
        {tr('What')}
        <input
          autoFocus
          value={draft.title}
          placeholder={tr('e.g. meeting with the customer')}
          onChange={(e) => change({ title: e.target.value })}
        />
      </label>
      <div className="appointment-when">
        <label>
          {tr('Day')}
          <input
            type="date"
            required
            max="9999-12-31"
            value={draft.day}
            onChange={(e) => change({ day: e.target.value })}
          />
        </label>
        <label>
          {tr('From')}
          <input
            type="time"
            value={start_time ?? ''}
            onChange={(e) =>
              change({ start_time: e.target.value || null, end_time: e.target.value ? end_time : null })
            }
          />
        </label>
        <label>
          {tr('To')}
          <input
            type="time"
            disabled={!start_time}
            value={end_time ?? ''}
            onChange={(e) => change({ end_time: e.target.value || null })}
          />
        </label>
      </div>
      <ErrorText>{endsBefore ? tr('It must end after it starts.') : null}</ErrorText>
      {onlyDay ? null : (
        <div className="appointment-repeat">
          <Choice
            label={tr('Repeats')}
            value={draft.repeat ?? ''}
            options={[{ id: '', title: tr('Never') }, ...REPEATS.map(([id, title]) => ({ id, title: tr(title) }))]}
            onChange={(id) =>
              change({ repeat: (id || null) as Repeat | null, repeat_until: id ? draft.repeat_until : null })
            }
          />
          {draft.repeat ? (
            <label>
              {tr('Until')}
              <input
                type="date"
                max="9999-12-31"
                value={draft.repeat_until ?? ''}
                onChange={(e) => change({ repeat_until: e.target.value || null })}
              />
            </label>
          ) : null}
        </div>
      )}
      <ErrorText>{never ? tr('It never falls on a day before this date.') : null}</ErrorText>
      <Choice
        label={tr('Project')}
        value={draft.project_id ?? ''}
        options={[{ id: '', title: tr('No project') }, ...projects]}
        onChange={(id) => change({ project_id: id || null })}
      />
      <div className="appointment-url">
        <label>
          {tr('URL')}
          {/* Not of type `url`: that refuses an address without `https://`. */}
          <input
            inputMode="url"
            value={draft.url}
            placeholder={tr('e.g. the link of a Teams meeting')}
            onChange={(e) => change({ url: e.target.value })}
          />
        </label>
        <OpenUrlButton url={draft.url} />
      </div>
      <label>
        {tr('Notes')}
        <textarea rows={3} value={draft.notes} onChange={(e) => change({ notes: e.target.value })} />
      </label>
      {appointment ? (
        <div className="appointment-more">
          <button
            type="button"
            className="ghost small"
            disabled={!ready || projects.length === 0}
            onClick={() => setTurning(true)}
          >
            {tr('Turn into an Item')}
          </button>
          <button
            type="button"
            className="ghost small"
            onClick={() => {
              onClose()
              askDelete({
                title: tr('Delete “{0}”?', appointment.title),
                message: onlyDay
                  ? tr('The appointment is deleted only on {0}.', formatDate(day))
                  : inSeries
                    ? tr('The appointment is deleted on every day, past ones too.')
                    : tr('The appointment is deleted.'),
                run: () => (onlyDay ? deleteOneDay(appointment, day) : deleteAppointment(appointment.id)),
                done: tr('Appointment deleted'),
              })
            }}
          >
            {tr('Delete')}
          </button>
        </div>
      ) : null}
    </Dialog>
  )
}
