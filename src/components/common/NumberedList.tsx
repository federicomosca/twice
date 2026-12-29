type Props = {
  rows: { id: string; title: string }[]
  /** The number of the first row. */
  first?: number
  onOpen: (id: string) => void
}

/** Titles to open, numbered. */
export function NumberedList({ rows, first = 1, onOpen }: Props) {
  return (
    <ol className="notes-numbered-list">
      {rows.map((row, index) => (
        <li key={row.id}>
          <button type="button" onClick={() => onOpen(row.id)}>
            <span className="notes-list-index" aria-hidden>
              {first + index}.
            </span>
            <span className="notes-list-title">{row.title}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}
