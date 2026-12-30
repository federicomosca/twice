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
  const { open, openCreated, refresh, flash } = useApp()
  // A note is named after the moment it is written, unless told otherwise.
  const [suggested] = useState(() => (record.type === 'note' ? formatLocalDateTime() : ''))
  const [typed, setTyped] = useState(suggested)
  const [color, setColor] = useState(BOOK_COLOR)
  const relateTo = record.type === 'item' && record.relateToItemId ? getItem(record.relateToItemId) : null
  const [related, setRelated] = useState(relateTo !== null)

  const name = typed.trim() || suggested
  const nameError = record.type === 'account' ? accountNameError(name) : null

  const save = (): NavSelection => {
    switch (record.type) {
      case 'account':
        return { kind: 'account', id: createAccount(name).id }
      case 'note':
        return { kind: 'note', id: createNote(name).id }
      case 'book':
        return { kind: 'book', id: createBook(name, color).id }
      case 'topic':
        return { kind: 'topic', id: createTopic(record.projectId, name).id }
      case 'item': {
        const item = createItem({
          project_id: record.projectId,
          topic_id: record.topicId,
          title: name,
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
      canConfirm={Boolean(name) && !nameError}
      onConfirm={create}
      onCancel={onClose}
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
