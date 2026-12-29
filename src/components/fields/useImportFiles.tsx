import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { MAX_DOCUMENT_BYTES } from '../../db/documents'
import type { DocumentPlace } from '../../db/types'
import { formatSize, importFiles } from '../../lib/documents'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from '../dialogs/Dialog'

/** Above this size a file is imported only after a warning. */
const HEAVY_DOCUMENT_BYTES = 1024 * 1024

type Question = { files: File[]; resolve: (accepted: boolean) => void }

/**
 * Import files, warning first about the heavy ones and those over the limit.
 * Returns the import and the warning to put in the page.
 */
export function useImportFiles() {
  const { flash } = useApp()
  const [question, setQuestion] = useState<Question | null>(null)

  const run = async (place: DocumentPlace, files: File[]) => {
    const fits = files.filter((file) => file.size <= MAX_DOCUMENT_BYTES)
    let chosen = fits
    if (files.some((file) => file.size > HEAVY_DOCUMENT_BYTES)) {
      const accepted = await new Promise<boolean>((resolve) => setQuestion({ files, resolve }))
      setQuestion(null)
      if (!accepted) chosen = fits.filter((file) => file.size <= HEAVY_DOCUMENT_BYTES)
    }
    return chosen.length ? importFiles(place, chosen, flash) : 0
  }

  let dialog = null
  if (question) {
    const tooBig = question.files.filter((file) => file.size > MAX_DOCUMENT_BYTES)
    const heavy = question.files.filter(
      (file) => file.size > HEAVY_DOCUMENT_BYTES && file.size <= MAX_DOCUMENT_BYTES,
    )
    const limit = Math.round(MAX_DOCUMENT_BYTES / (1024 * 1024))
    const names = (list: File[]) => (
      <ul>
        {list.map((file, i) => (
          <li key={i}>
            {file.name} <span className="muted small">{formatSize(file.size)}</span>
          </li>
        ))}
      </ul>
    )
    dialog = (
      <Dialog
        alert
        title={heavy.length ? tr('Large file') : tr('File too large')}
        onClose={() => question.resolve(false)}
        onSubmit={() => question.resolve(true)}
        actions={
          heavy.length ? (
            <>
              <button type="button" className="ghost" onClick={() => question.resolve(false)}>
                {tr('Cancel')}
              </button>
              <button type="submit" autoFocus>
                {tr('Import anyway')}
              </button>
            </>
          ) : (
            <button type="submit" autoFocus>
              {tr('Got it')}
            </button>
          )
        }
      >
        {tooBig.length ? (
          <>
            <p className="confirm-message">{tr('Over {0} MB, cannot be imported:', limit)}</p>
            {names(tooBig)}
          </>
        ) : null}
        {heavy.length ? (
          <>
            <p className="confirm-message">{tr('Makes saves and backups heavier:')}</p>
            {names(heavy)}
          </>
        ) : null}
        <p className="confirm-message">{tr('You can keep it in a folder and note its local path.')}</p>
      </Dialog>
    )
  }

  return { run, dialog }
}
