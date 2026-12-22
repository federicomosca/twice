import { useState, useSyncExternalStore } from 'react'
import { getPersistError } from '../db/client'
import {
  copyNow,
  getLiveCopyStatus,
  subscribeLiveCopy,
  type LiveCopyStatus,
} from '../db/liveCopy'
import { formatDateTime, formatLocalDate, parseStoredDate } from '../lib/formatDate'

export function useLiveCopyStatus(): LiveCopyStatus {
  return useSyncExternalStore(subscribeLiveCopy, getLiveCopyStatus)
}

/** `14:32` today, with the date otherwise. */
export function liveCopyTime(iso: string): string {
  const full = formatDateTime(iso)
  const date = parseStoredDate(iso)
  const today = date && formatLocalDate(date) === formatLocalDate(new Date())
  return today ? full.slice(-5) : full
}

/** Sidebar line with the time of the last live backup; hidden when it is off. */
export function LiveCopyIndicator({ onOpen }: { onOpen: () => void }) {
  const status = useLiveCopyStatus()
  if (!status.enabled) return null
  const state = status.lastError ? 'failed' : status.waiting ? 'waiting' : 'ok'
  const title = {
    failed: `The live backup is not up to date: ${status.lastError}`,
    waiting: 'The latest changes are saved on this PC and will be copied shortly',
    ok: 'The live backup has all your changes',
  }[state]
  return (
    <button
      type="button"
      className={`live-copy-line ${state}`}
      title={title}
      onClick={onOpen}
    >
      <span className="live-copy-dot" aria-hidden />
      <span>
        {state === 'failed' ? 'Copy failed · ' : null}
        {status.lastCopyAt
          ? `Last copy: ${liveCopyTime(status.lastCopyAt)}`
          : 'No copy yet'}
        {state === 'waiting' ? ' · updating soon' : null}
      </span>
    </button>
  )
}

/** Shown when the live backup starts failing, until it works or is hidden. */
export function LiveCopyErrorBanner({ onOpen }: { onOpen: () => void }) {
  const { enabled, lastError, lastCopyAt } = useLiveCopyStatus()
  const [hidden, setHidden] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!lastError && hidden) setHidden(false)
  // An unsaved vault is the bigger problem and has its own banner.
  if (!enabled || !lastError || hidden || getPersistError()) return null

  const retry = async () => {
    setBusy(true)
    await copyNow()
    setBusy(false)
  }

  return (
    <div className="save-error" role="alert">
      <div className="save-error-text">
        <strong>The live backup is not up to date.</strong> Your changes are saved
        on this PC.{' '}
        {lastCopyAt ? `Last copy: ${liveCopyTime(lastCopyAt)}. ` : null}
        TWICE keeps trying every minute.
        <span className="save-error-detail">{lastError}</span>
      </div>
      <button type="button" disabled={busy} onClick={() => void retry()}>
        {busy ? 'Copying…' : 'Try again'}
      </button>
      <button type="button" className="ghost" onClick={onOpen}>
        Settings
      </button>
      <button type="button" className="ghost" onClick={() => setHidden(true)}>
        Hide
      </button>
    </div>
  )
}
