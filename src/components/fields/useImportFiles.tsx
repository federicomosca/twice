import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { MAX_DOCUMENT_MB } from '../../db/documents'
import type { DocumentPlace } from '../../db/types'
import { formatSize, importFiles } from '../../lib/documents'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from '../dialogs/Dialog'

const isTooBig = (file: File) => file.size > MAX_DOCUMENT_MB * 1024 * 1024

/** Import files, and say which are over the limit: returns the import and what to put in the page. */
export function useImportFiles() {
  const { flash } = useApp()
  const [tooBig, setTooBig] = useState<File[]>([])

  const run = (place: DocumentPlace, files: File[]) => {
    setTooBig(files.filter(isTooBig))
    return importFiles(place, files.filter((file) => !isTooBig(file)), flash)
  }

  const close = () => setTooBig([])
  const dialog = tooBig.length ? (
    <Dialog
      alert
      title={tr('File too large')}
      onClose={close}
      onSubmit={close}
      actions={
        <button type="submit" autoFocus>
          {tr('Got it')}
        </button>
      }
    >
      <p className="confirm-message">{tr('Over {0} MB, cannot be imported:', MAX_DOCUMENT_MB)}</p>
      <ul>
        {tooBig.map((file, i) => (
          <li key={i}>
            {file.name} <span className="muted small">{formatSize(file.size)}</span>
          </li>
        ))}
      </ul>
      <p className="confirm-message">{tr('You can keep it in a folder and note its local path.')}</p>
    </Dialog>
  ) : null

  return { run, dialog }
}
