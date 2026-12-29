import { useState, type ReactNode } from 'react'
import { useApp } from '../../app/AppContext'
import { listBooks, listChapters } from '../../db/books'
import { listKnowledgePages } from '../../db/knowledge'
import type { Destination } from '../../db/placeText'
import { tr } from '../../lib/i18n/tr'
import { treeProjects } from '../../lib/tree'
import { IconBook, IconKnowledge } from '../common/KindIcons'
import { Dialog } from './Dialog'

type Props = {
  title: string
  confirmLabel: string
  className?: string
  /** The project to offer first. */
  project?: string
  /** The name to offer for a new area. */
  area: string
  /** What to know before going on, about Books or about the Knowledge. */
  hint: (toBook: boolean) => string | false
  onPick: (to: Destination) => void
  onClose: () => void
  /** The text itself, when it can be changed first. */
  children?: ReactNode
}

/** Where a text goes: into a Book, or into the Knowledge of a project. */
export function DestinationDialog({
  title,
  confirmLabel,
  className,
  project,
  area,
  hint,
  onPick,
  onClose,
  children,
}: Props) {
  const { tree } = useApp()
  const books = listBooks()
  const projects = treeProjects(tree).map((row) => row.project)

  const [toBook, setToBook] = useState(true)
  /** Empty: a new book. */
  const [bookId, setBookId] = useState(books[0]?.id ?? '')
  const [bookName, setBookName] = useState('')
  const [chapterId, setChapterId] = useState('')
  const [projectId, setProjectId] = useState((projects.find(({ id }) => id === project) ?? projects[0])?.id ?? '')
  const areas = listKnowledgePages(projectId)
  /** Empty: a new area. Undefined: not chosen yet, so the first one. */
  const [pickedArea, setPickedArea] = useState<string>()
  const areaId = pickedArea ?? areas[0]?.id ?? ''
  const [areaName, setAreaName] = useState(area)

  const pick = () =>
    onPick(
      toBook
        ? bookId
          ? { kind: 'book', book_id: bookId, chapter_id: chapterId || null }
          : { kind: 'new-book', title: bookName }
        : areaId
          ? { kind: 'area', pageId: areaId }
          : { kind: 'new-area', projectId, title: areaName },
    )

  const tab = (book: boolean, name: string, Icon: typeof IconBook) => (
    <button type="button" aria-pressed={toBook === book} onClick={() => setToBook(book)}>
      <Icon className="kind-icon" />
      {name}
    </button>
  )

  return (
    <Dialog
      title={title}
      confirmLabel={confirmLabel}
      className={className}
      closeOnClickOutside={!children}
      canConfirm={Boolean(toBook ? bookId || bookName.trim() : projectId && (areaId || areaName.trim()))}
      onSubmit={pick}
      onClose={onClose}
    >
      <div className="move-tabs">
        {tab(true, tr('Into a Book'), IconBook)}
        {tab(false, tr('Into Knowledge'), IconKnowledge)}
      </div>
      {toBook ? (
        <>
          <Choice
            label={tr('Book')}
            value={bookId}
            options={[...books, { id: '', title: tr('New Book…') }]}
            onChange={(id) => {
              setBookId(id)
              setChapterId('')
            }}
          />
          {bookId ? (
            <Choice
              label={tr('Chapter')}
              value={chapterId}
              options={[{ id: '', title: tr('— None —') }, ...listChapters(bookId)]}
              onChange={setChapterId}
            />
          ) : (
            <label>
              {tr('Book name')}
              <input value={bookName} onChange={(e) => setBookName(e.target.value)} />
            </label>
          )}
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
        </>
      )}
      {children}
      {hint(toBook) ? <p className="muted small">{hint(toBook)}</p> : null}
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
