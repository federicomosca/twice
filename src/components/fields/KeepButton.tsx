import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { placeText, type Destination, type Source } from '../../db/placeText'
import { tr } from '../../lib/i18n/tr'
import { IconBook } from '../common/KindIcons'
import { DestinationDialog } from '../dialogs/DestinationDialog'
import { NotesEditor } from '../notes/NotesEditor'

type Props = {
  source: Source
  title: string
  notes: string
  projectId: string
}

/**
 * What an Item or a Topic taught, kept where it is found again: a copy of its
 * notes, changed first if needed, in a Book or in the Knowledge.
 */
export function KeepButton(props: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="ghost icon-action"
        title={tr('Keep what you learnt, in a Book or in the Knowledge')}
        aria-label={tr('Keep what you learnt')}
        onClick={() => setOpen(true)}
      >
        <IconBook className="kind-icon" />
      </button>
      {open ? <KeepDialog {...props} onClose={() => setOpen(false)} /> : null}
    </>
  )
}

function KeepDialog({ source, title, notes, projectId, onClose }: Props & { onClose: () => void }) {
  const { open, refresh, flash } = useApp()
  const [text, setText] = useState(notes)

  const keep = (to: Destination) => {
    open(placeText({ title, body: text, source }, to))
    refresh()
    flash(tr('Text kept'))
  }

  return (
    <DestinationDialog
      title={tr('Keep what you learnt')}
      confirmLabel={tr('Keep')}
      className="keep-dialog"
      project={projectId}
      area={title}
      hint={() => tr('This is a copy: the notes of “{0}” do not change, and a link leads back there.', title)}
      onPick={keep}
      onClose={onClose}
    >
      <div className="keep-text">
        <span>{tr('Text to keep')}</span>
        <NotesEditor value={notes} rows={8} aria-label={tr('Text to keep')} onChange={setText} />
      </div>
    </DestinationDialog>
  )
}
