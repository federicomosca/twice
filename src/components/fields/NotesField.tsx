import { useId } from 'react'
import { usePref } from '../../hooks/usePref'
import { temaNotesOpenPref } from '../../lib/appPrefs'
import { tr } from '../../lib/i18n/tr'
import { Chevron } from '../common/Chevron'
import { NotesEditor } from '../notes/NotesEditor'

type Props = {
  value: string
  label: string
  onChange: (notes: string) => void
}

/** The notes of a Topic or an Item; open or closed on all of them alike. */
export function NotesField({ value, label, onChange }: Props) {
  const [open, setOpen] = usePref(temaNotesOpenPref)
  const id = useId()
  return (
    <div className="body-field tema-notes-field">
      <button
        type="button"
        className="tema-notes-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <Chevron open={open} />
        <span>{tr('Notes')}</span>
      </button>
      {open ? (
        <div id={id}>
          <NotesEditor value={value} rows={8} aria-label={label} onChange={onChange} />
        </div>
      ) : null}
    </div>
  )
}
