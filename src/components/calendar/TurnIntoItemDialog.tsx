import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { type AppointmentDraft, turnIntoItem } from '../../db/appointments'
import type { Occurrence } from '../../lib/appointments'
import { normalizeCalendarDay } from '../../lib/calendarDates'
import { formatDate } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { treeProjects } from '../../lib/tree'
import { Choice } from '../dialogs/Choice'
import { Dialog } from '../dialogs/Dialog'

type Props = {
  occurrence: Occurrence
  /** The appointment as it is being written. */
  draft: AppointmentDraft
  onBack: () => void
  onDone: () => void
}

/** Asks where the Item goes: its name, due date and notes come from the appointment. */
export function TurnIntoItemDialog({ occurrence: { day, appointment }, draft, onBack, onDone }: Props) {
  const { tree, refresh, openCreated } = useApp()
  const projects = treeProjects(tree).map(({ project }) => project)
  const [title, setTitle] = useState(draft.title)
  const [projectId, setProjectId] = useState(
    projects.some(({ id }) => id === draft.project_id) ? draft.project_id! : '',
  )
  const [topicId, setTopicId] = useState('')
  const [moveTopic, setMoveTopic] = useState(true)

  const topics = projects.find(({ id }) => id === projectId)?.topics ?? []
  const topicDue = normalizeCalendarDay(topics.find(({ id }) => id === topicId)?.due_at)
  // An Item cannot be due after its Topic.
  const topicEarlier = topicDue !== null && topicDue < draft.day
  const options = (first: string, records: { id: string; title: string }[]) => [
    { id: '', title: first },
    ...records.map(({ id, title }) => ({ id, title })),
  ]

  return (
    <Dialog
      title={tr('Turn into an Item')}
      message={
        appointment.repeat
          ? tr('The Item is due on {0}. The other days of the series stay.', formatDate(draft.day))
          : tr('The Item is due on {0}. The appointment leaves the Calendar.', formatDate(draft.day))
      }
      closeOnClickOutside={false}
      onClose={onBack}
      confirmLabel={tr('Create')}
      canConfirm={Boolean(title.trim() && projectId)}
      onSubmit={() => {
        const item = turnIntoItem(appointment, day, draft, {
          title,
          project_id: projectId,
          topic_id: topicId || null,
          moveTopic: topicEarlier && moveTopic,
        })
        refresh()
        onDone()
        openCreated({ kind: 'item', id: item.id })
      }}
    >
      <label>
        {tr('Item title')}
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <Choice
        label={tr('Project')}
        value={projectId}
        options={options(tr('— Select project —'), projects.map(({ id, name }) => ({ id, title: name })))}
        onChange={(id) => {
          setProjectId(id)
          setTopicId('')
        }}
      />
      <Choice
        label={tr('Topic')}
        value={topicId}
        options={options(tr('— Quick Item —'), topics)}
        onChange={setTopicId}
      />
      {topicEarlier ? (
        <>
          <label className="check">
            <input type="checkbox" checked={moveTopic} onChange={(e) => setMoveTopic(e.target.checked)} />
            <span>
              {tr(
                'Move the due date of the Topic to {0} too. It is now {1}, and an Item cannot be due after its Topic.',
                formatDate(draft.day),
                formatDate(topicDue),
              )}
            </span>
          </label>
          {moveTopic ? null : <p className="muted small">{tr('The Item will be due with its Topic.')}</p>}
        </>
      ) : null}
    </Dialog>
  )
}
