import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { listBooks, listChapters } from '../../db/books'
import { listDocuments } from '../../db/documents'
import { listKnowledgePages } from '../../db/knowledge'
import { moveNote } from '../../db/moveNote'
import type { Note } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { treeProjects } from '../../lib/tree'
import { IconBook, IconKnowledge } from '../common/KindIcons'
import { Dialog } from '../dialogs/Dialog'

type Props = { note: Note; onClose: () => void }

/** “Move to…”: into a Book, or into the Knowledge of a project. */
export function MoveNoteDialog({ note, onClose }: Props) {
  const { tree, replace, refresh, flash } = useApp()
  const books = listBooks()
  const projects = treeProjects(tree).map(({ project }) => project)

  const [toBook, setToBook] = useState(true)
  const [bookId, setBookId] = useState(books[0]?.id ?? '')
  const [chapterId, setChapterId] = useState('')
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '')
  const areas = listKnowledgePages(projectId)
  /** Empty: a new area. Undefined: not chosen yet, so the first one. */
  const [pickedArea, setPickedArea] = useState<string>()
  const areaId = pickedArea ?? areas[0]?.id ?? ''
  const [areaName, setAreaName] = useState(note.title)

  const move = () => {
    const page = moveNote(
      note,
      toBook
        ? { kind: 'book', book_id: bookId || null, chapter_id: chapterId || null }
        : areaId
          ? { kind: 'area', pageId: areaId }
          : { kind: 'new-area', projectId, title: areaName },
    )
    replace(page)
    refresh()
    flash(tr('Note moved'))
  }

  const tab = (book: boolean, name: string, Icon: typeof IconBook) => (
    <button type="button" aria-pressed={toBook === book} onClick={() => setToBook(book)}>
      <Icon className="kind-icon" />
      {name}
    </button>
  )

  return (
    <Dialog
      title={tr('Move “{0}”', note.title)}
      confirmLabel={tr('Move')}
      canConfirm={toBook || Boolean(projectId && (areaId || areaName.trim()))}
      onSubmit={move}
      onClose={onClose}
    >
      <div className="move-tabs">
        {tab(true, tr('Into a Book'), IconBook)}
        {tab(false, tr('Into a Knowledge'), IconKnowledge)}
      </div>
      {toBook ? (
        <>
          <Choice
            label={tr('Book')}
            value={bookId}
            options={[...books, { id: '', title: tr('Loose pages') }]}
            onChange={(id) => {
              setBookId(id)
              setChapterId('')
            }}
          />
          <Choice
            label={tr('Chapter')}
            value={chapterId}
            options={[{ id: '', title: tr('— None —') }, ...(bookId ? listChapters(bookId) : [])]}
            onChange={setChapterId}
          />
        </>
      ) : (
        <>
          <Choice
            label={tr('Project')}
            value={projectId}
            options={projects.map(({ id, name }) => ({ id, title: name }))}
            onChange={(id) => {
              setProjectId(id)
              setPickedArea(undefined)
            }}
          />
          <Choice
            label={tr('Area')}
            value={areaId}
            options={[...areas, { id: '', title: tr('New area…') }]}
            onChange={setPickedArea}
          />
          {areaId ? null : (
            <label>
              {tr('Area name')}
              <input value={areaName} onChange={(e) => setAreaName(e.target.value)} />
            </label>
          )}
          {listDocuments({ kind: 'note', id: note.id }).length > 0 ? (
            <p className="muted small">{tr('Its documents go to the project.')}</p>
          ) : null}
        </>
      )}
    </Dialog>
  )
}

type ChoiceProps = {
  label: string
  value: string
  options: { id: string; title: string }[]
  onChange: (id: string) => void
}

function Choice({ label, value, options, onChange }: ChoiceProps) {
  return (
    <label>
      {label}
      <select value={value} disabled={options.length < 2} onChange={(e) => onChange(e.target.value)}>
        {options.map(({ id, title }) => (
          <option key={id} value={id}>{title}</option>
        ))}
      </select>
    </label>
  )
}
