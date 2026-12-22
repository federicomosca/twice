import { useState, useSyncExternalStore } from 'react'
import {
  flushPersist,
  getPersistError,
  persistDatabase,
  subscribePersistError,
} from '../db/client'

type Props = {
  onSaved: () => void
  onExport: () => void
}

/** Stays on screen while the latest changes exist only in memory. */
export function SaveErrorBanner({ onSaved, onExport }: Props) {
  const error = useSyncExternalStore(subscribePersistError, getPersistError)
  const [busy, setBusy] = useState(false)
  if (!error) return null

  const retry = async () => {
    setBusy(true)
    persistDatabase()
    await flushPersist()
    setBusy(false)
    if (!getPersistError()) onSaved()
  }

  return (
    <div className="save-error" role="alert">
      <div className="save-error-text">
        <strong>Your latest changes are not saved.</strong> Keep TWICE open:
        they are lost if you quit now. Free some disk space or close programs
        using the vault file, then try again.
        <span className="save-error-detail">{error}</span>
      </div>
      <button type="button" disabled={busy} onClick={() => void retry()}>
        {busy ? 'Saving…' : 'Try again'}
      </button>
      <button type="button" className="ghost" onClick={onExport}>
        Export a copy
      </button>
    </div>
  )
}
