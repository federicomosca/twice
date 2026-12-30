import { useState } from 'react'
import { NameDialog } from '../components/dialogs/NameDialog'
import { ColorChoice } from '../components/common/ColorChoice'
import { ErrorText } from '../components/common/ErrorText'
import { accountNameError, createAccount } from '../db/accounts'
import { BOOK_COLOR, createBook } from '../db/books'
import { createItem, getItem } from '../db/items'
import { createNote } from '../db/notes'
import { addItemRelation } from '../db/relations'
import { createTopic } from '../db/topics'
import type { NavSelection } from '../db/types'
import { errorDetail } from '../lib/errors'
import { formatLocalDateTime } from '../lib/formatDate'
import { treeProjects } from '../lib/tree'
import { tr } from '../lib/i18n/tr'
import { type NewRecord, useApp } from './AppContext'

const TEXT = {
  account: { title: 'New account', label: 'Account name' },
  topic: { title: 'New topic', label: 'Topic title' },
  item: { title: 'New Item', label: 'Item title' },
  note: { title: 'New note', label: 'Note title' },
  book: { title: 'New book', label: 'Book title' },
}

/** Asks for the name of a new account, Topic, Item, note or Book, then creates it. */
export function CreateRecordDialog({
  record,
  onClose,
}: {
  record: NewRecord
  onClose: () => void
}) {
  const { tree, open, openCreated, refresh, flash } = useApp()
  // A note is named after the moment it is written, unless told otherwise.
  const [suggested] = useState(() => (record.type === 'note' ? formatLocalDateTime() : ''))
  const [typed, setTyped] = useState(suggested)
  const [color, setColor] = useState(BOOK_COLOR)
  const inProject = record.type === 'topic' || record.type === 'item' ? record : null
  const askWhere = inProject !== null && !inProject.projectId
  const [projectId, setProjectId] = useState(inProject?.projectId ?? '')
  const [topicId, setTopicId] = useState(record.type === 'item' ? (record.topicId ?? '') : '')
  const relateTo = record.type === 'item' && record.relateToItemId ? getItem(record.relateToItemId) : null
  const [related, setRelated] = useState(relateTo !== null)

  const name = typed.trim() || suggested
  const nameError = record.type === 'account' ? accountNameError(name) : null
  const projects = askWhere ? treeProjects(tree).map(({ project }) => project) : []
  const topics = projects.find((p) => p.id === projectId)?.topics ?? []

  const save = (): NavSelection => {
    switch (record.type) {
      case 'account':
        return { kind: 'account', id: createAccount(name).id }
      case 'note':
        return { kind: 'note', id: createNote(name).id }
      case 'book':
        return { kind: 'book', id: createBook(name, color).id }
      case 'topic':
        return { kind: 'topic', id: createTopic(projectId, name, '', record.dueAt).id }
      case 'item': {
        const item = createItem({
          project_id: projectId,
          topic_id: topicId || null,
          title: name,
          due_at: record.dueAt,
        })
        if (relateTo && related) {
          try {
            addItemRelation(relateTo.id, item.id, 'related')
          } catch (err) {
            flash(errorDetail(err))
          }
        }
        return { kind: 'item', id: item.id }
      }
    }
  }

  const create = () => {
    const page = save()
    refresh()
    onClose()
    // A related Item always opens: it was started from another one.
    if (relateTo && related) open(page)
    else openCreated(page)
  }

  return (
    <NameDialog
      title={tr(TEXT[record.type].title)}
      label={tr(TEXT[record.type].label)}
      placeholder={record.type === 'item' ? tr('e.g. prepare customer demo') : undefined}
      value={typed}
      onChange={setTyped}
      canConfirm={Boolean(name) && !nameError && (!askWhere || Boolean(projectId))}
      onConfirm={create}
      onCancel={onClose}
      before={
        askWhere ? (
          <>
            <label>
              <span>{tr('Project')}</span>
              <select
                value={projectId}
                aria-label={tr('Project')}
                onChange={(e) => {
                  setProjectId(e.target.value)
                  setTopicId('')
                }}
              >
                <option value="">{tr('— Select project —')}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            {record.type === 'item' ? (
              <label>
                <span>{tr('Topic')}</span>
                <select
                  value={topicId}
                  aria-label={tr('Topic')}
                  disabled={!projectId}
                  onChange={(e) => setTopicId(e.target.value)}
                >
                  <option value="">{tr('— Quick Item —')}</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </>
        ) : null
      }
    >
      <ErrorText>{nameError}</ErrorText>
      {record.type === 'book' ? <ColorChoice value={color} onChange={setColor} /> : null}
      {relateTo ? (
        <label className="check">
          <input
            type="checkbox"
            checked={related}
            onChange={(e) => setRelated(e.target.checked)}
          />
          <span>{tr('Related to “')}{relateTo.title}”</span>
        </label>
      ) : null}
    </NameDialog>
  )
}
