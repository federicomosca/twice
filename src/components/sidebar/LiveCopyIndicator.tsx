import { useState, useSyncExternalStore } from 'react'
import { getPersistError } from '../../vault/saveVault'
import {
  copyNow,
  getLiveCopyStatus,
  subscribeLiveCopy,
  type LiveCopyStatus,
} from '../../vault/liveCopy'
import { formatDateTime, formatLocalDate, parseStoredDate } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'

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
    failed: tr('The live backup is not up to date: {0}', status.lastError),
    waiting: tr('The latest changes are saved on this PC and will be copied shortly'),
    ok: tr('The live backup has all your changes'),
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
        {state === 'failed' ? tr('Copy failed · ') : null}
        {status.lastCopyAt
          ? tr('Last copy: {0}', liveCopyTime(status.lastCopyAt))
          : tr('No copy yet')}
        {state === 'waiting' ? tr(' · updating soon') : null}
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
        <strong>{tr('The live backup is not up to date.')}</strong>{tr(' Your changes are saved on this PC.')}{' '}
        {lastCopyAt ? tr('Last copy: {0}. ', liveCopyTime(lastCopyAt)) : null}{tr('TWICE keeps trying every minute.')}<span className="save-error-detail">{lastError}</span>
      </div>
      <button type="button" disabled={busy} onClick={() => void retry()}>
        {busy ? tr('Copying…') : tr('Try again')}
      </button>
      <button type="button" className="ghost" onClick={onOpen}>{tr('Settings')}</button>
      <button type="button" className="ghost" onClick={() => setHidden(true)}>{tr('Hide')}</button>
    </div>
  )
}
