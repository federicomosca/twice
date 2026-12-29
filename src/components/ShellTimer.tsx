import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { getItem } from '../db/items'
import { getProject } from '../db/projects'
import { getTema } from '../db/topics'
import {
  createTimeEntry,
  lastWorkedItemId,
  deleteTimeEntry,
  entrySubject,
  getAnyRunningTimer,
  startTimer,
  stopTimer,
  timeEntryMs,
  type TimeEntry,
  type TimeSubject,
} from '../db/timeAndActivity'
import {
  clearDraft,
  draftElapsedMs,
  draftRecordFields,
  loadDraft,
  onDraftChange,
  pauseDraft,
  registerDraftConflictResolver,
  resumeDraft,
  setDraftItem,
  startDraft,
} from '../lib/draftTimer'
import { signalTimerActivity } from '../lib/idleTrackingNudge'
import { syncTimerTaskbarOverlay } from '../lib/timerOverlay'
import {
  clearTimerSession,
  loadTimerSession,
  markSessionPaused,
  markSessionRunning,
  beginRunningSession,
} from '../lib/timerSession'
import { dropResumeOffer, resumeOfferFor } from '../lib/resumeOffer'
import { getOpenVaultId } from '../db/client'
import { ConfirmDialog } from './ConfirmDialog'
import { ItemPickerDialog } from './ItemPickerDialog'
import { IconClose, IconPause, IconTracking, IconTrash } from './KindIcons'
import { tr } from '../lib/i18n/tr'

type Props = {
  /** `row` in the sidebar, `pill` in the top strip when the sidebar is collapsed. */
  variant: 'row' | 'pill'
  onChanged?: () => void
  onFlash?: (message: string, openPath?: string) => void
  onOpenItem?: (id: string) => void
  onOpenTema?: (id: string) => void
  /** The single instance that answers “a free timer is open” prompts. */
  handlesConflicts?: boolean
}

type View =
  | { kind: 'idle'; offer?: { itemId: string; title: string } }
  | {
      kind: 'draft'
      running: boolean
      elapsedMs: number
      itemId: string | null
      itemTitle: string
      context: string
    }
  | {
      kind: 'linked'
      running: boolean
      elapsedMs: number
      subject: TimeSubject
      title: string
      context: string
      entry: TimeEntry | null
    }

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${h}:${pad(m)}:${pad(s)}`
}

function describeSubject(subject: TimeSubject): { title: string; context: string } {
  if (subject.kind === 'item') {
    const item = getItem(subject.id)
    const project = item ? getProject(item.project_id) : null
    const tema = item?.tema_id ? getTema(item.tema_id) : null
    return {
      title: item?.title?.trim() || tr('Item'),
      context: [project?.name, tema?.title ?? (item ? tr('Quick Items') : '')]
        .filter(Boolean)
        .join(' › '),
    }
  }
  const tema = getTema(subject.id)
  const project = tema ? getProject(tema.project_id) : null
  return { title: tema?.title?.trim() || tr('Topic'), context: project?.name ?? '' }
}

function describeDraftItem(itemId: string | null): { itemTitle: string; context: string } {
  if (!itemId || !getItem(itemId)) return { itemTitle: '', context: '' }
  const d = describeSubject({ kind: 'item', id: itemId })
  return { itemTitle: d.title, context: d.context }
}

function readView(now: number): View {
  try {
    return readViewUnsafe(now)
  } catch {
    // Vault not loaded yet (start-up, workspace switch, locked).
    return { kind: 'idle' }
  }
}

/** The Item to propose for Resume while nothing is being tracked. */
function readOffer(vaultId: string): View {
  const itemId = resumeOfferFor(vaultId, lastWorkedItemId)
  const item = itemId ? getItem(itemId) : null
  if (!item || item.status !== 'in_progress') return { kind: 'idle' }
  return {
    kind: 'idle',
    offer: { itemId: item.id, title: item.title.trim() || tr('Item') },
  }
}

function readViewUnsafe(now: number): View {
  const entry = getAnyRunningTimer()
  const subject = entry ? entrySubject(entry) : null
  const session = loadTimerSession()
  if (entry && subject) {
    const accumulated =
      session && session.kind === subject.kind && session.id === subject.id
        ? session.accumulatedMs
        : 0
    return {
      kind: 'linked',
      running: true,
      elapsedMs: accumulated + timeEntryMs(entry, now),
      subject,
      entry,
      ...describeSubject(subject),
    }
  }
  const draft = loadDraft()
  if (draft) {
    return {
      kind: 'draft',
      running: Boolean(draft.runningSince),
      elapsedMs: draftElapsedMs(draft, now),
      itemId: draft.itemId,
      ...describeDraftItem(draft.itemId),
    }
  }
  if (session?.status === 'paused') {
    const subj: TimeSubject = { kind: session.kind, id: session.id }
    return {
      kind: 'linked',
      running: false,
      elapsedMs: session.accumulatedMs,
      subject: subj,
      entry: null,
      ...describeSubject(subj),
    }
  }
  const vaultId = getOpenVaultId()
  return vaultId ? readOffer(vaultId) : { kind: 'idle' }
}

type Dialog =
  | { type: 'save' }
  | { type: 'assign' }
  | { type: 'discard' }
  | { type: 'conflict'; proceed: () => void; picking: boolean }

/**
 * The always-visible time tracker (Clockify-style). Starts a free timer that
 * is tied to an item only when saved, and shows/controls any timer started
 * from an item or Tema page.
 */
export function ShellTimer({
  variant,
  onChanged,
  onFlash,
  onOpenItem,
  onOpenTema,
  handlesConflicts = false,
}: Props) {
  const [now, setNow] = useState(() => Date.now())
  const [, setRev] = useState(0)
  const [dialog, setDialog] = useState<Dialog | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    const bump = () => {
      setNow(Date.now())
      setRev((n) => n + 1)
    }
    window.addEventListener('twice:timer-activity', bump)
    const off = onDraftChange(bump)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('twice:timer-activity', bump)
      off()
    }
  }, [])

  useEffect(() => {
    if (!handlesConflicts) return
    registerDraftConflictResolver((proceed) =>
      setDialog({ type: 'conflict', proceed, picking: false }),
    )
    return () => registerDraftConflictResolver(null)
  }, [handlesConflicts])

  const view = readView(now)
  const offer = view.kind === 'idle' ? view.offer : undefined

  // Any timer ends the proposal made when the vault was opened.
  useEffect(() => {
    const vaultId = getOpenVaultId()
    if (vaultId && view.kind !== 'idle') dropResumeOffer(vaultId)
  }, [view.kind])

  const changed = () => {
    syncTimerTaskbarOverlay()
    signalTimerActivity()
    setNow(Date.now())
    onChanged?.()
  }

  const resumeOffered = () => {
    if (!offer) return
    const subject: TimeSubject = { kind: 'item', id: offer.itemId }
    startTimer(subject)
    beginRunningSession(subject)
    changed()
  }

  const dismissOffer = () => {
    const vaultId = getOpenVaultId()
    if (vaultId) dropResumeOffer(vaultId)
    setRev((n) => n + 1)
  }

  const offerRow = offer ? (
    <>
      <button
        type="button"
        className="linkish shell-timer-label"
        onClick={() => onOpenItem?.(offer.itemId)}
        title={offer.title}
      >
        {offer.title}
      </button>
      <button type="button" className="shell-timer-resume" onClick={resumeOffered}>{tr('Resume')}</button>
      <button
        type="button"
        className="shell-timer-btn"
        onClick={dismissOffer}
        title={tr('Dismiss')}
        aria-label={tr('Dismiss')}
      >
        <IconClose className="kind-icon" />
      </button>
    </>
  ) : null

  const startFree = () => {
    const running = getAnyRunningTimer()
    if (running) stopTimer(running.id)
    clearTimerSession()
    startDraft()
    changed()
  }

  const pause = () => {
    if (view.kind === 'draft') {
      pauseDraft()
    } else if (view.kind === 'linked' && view.entry) {
      const segment = timeEntryMs(view.entry, Date.now())
      const session = loadTimerSession()
      const base =
        session && session.kind === view.subject.kind && session.id === view.subject.id
          ? session.accumulatedMs
          : 0
      stopTimer(view.entry.id)
      markSessionPaused(view.subject, base + segment)
    }
    changed()
  }

  const resume = () => {
    if (view.kind === 'draft') {
      resumeDraft()
    } else if (view.kind === 'linked' && !view.running) {
      const accumulated = loadTimerSession()?.accumulatedMs ?? 0
      startTimer(view.subject)
      markSessionRunning(view.subject, accumulated)
    }
    changed()
  }

  /** Linked: stop = save. Draft: ask which item gets the time. */
  const save = () => {
    if (view.kind === 'linked') {
      if (view.entry) stopTimer(view.entry.id)
      clearTimerSession()
      changed()
      return
    }
    if (view.kind !== 'draft') return
    const draft = pauseDraft()
    if (!draft || draft.accumulatedMs < 1000) {
      clearDraft()
      onFlash?.(tr('Nothing to save: the timer had no time'))
      changed()
      return
    }
    if (draft.itemId && getItem(draft.itemId)) {
      saveDraftOnItem(draft.itemId)
      return
    }
    setDialog({ type: 'save' })
  }

  const saveDraftOnItem = (itemId: string): boolean => {
    const draft = loadDraft()
    if (!draft) return false
    const record = createTimeEntry({ kind: 'item', id: itemId }, draftRecordFields(draft))
    if (!record) {
      onFlash?.(tr('Could not save the time record'))
      return false
    }
    clearDraft()
    onFlash?.(tr('Saved {0} on “{1}”', formatElapsed(draft.accumulatedMs), getItem(itemId)?.title ?? tr('Item')))
    changed()
    return true
  }

  const discard = () => {
    if (view.kind === 'draft') clearDraft()
    else if (view.kind === 'linked') {
      if (view.entry) deleteTimeEntry(view.entry.id)
      clearTimerSession()
    }
    changed()
  }

  const openSubject = () => {
    if (view.kind !== 'linked') return
    if (view.subject.kind === 'item') onOpenItem?.(view.subject.id)
    else onOpenTema?.(view.subject.id)
  }

  const closeDialog = () => setDialog(null)

  const dialogs: ReactNode = (
    <>
      {dialog?.type === 'save' && view.kind === 'draft' ? (
        <ItemPickerDialog
          title={tr('Which Item gets this time?')}
          subtitle={formatElapsed(view.elapsedMs)}
          confirmHint={tr('Cancel keeps the timer paused: nothing is lost.')}
          onPick={(id) => {
            if (saveDraftOnItem(id)) closeDialog()
          }}
          onCancel={closeDialog}
        />
      ) : null}
      {dialog?.type === 'assign' ? (
        <ItemPickerDialog
          title={tr('Track this time on…')}
          onPick={(id) => {
            setDraftItem(id)
            closeDialog()
          }}
          onCancel={closeDialog}
        />
      ) : null}
      {dialog?.type === 'discard' ? (
        <ConfirmDialog
          title={view.kind === 'draft' ? tr('Discard this timer?') : tr('Delete the running record?')}
          message={
            view.kind === 'draft'
              ? tr('The {0} tracked so far will be lost.', formatElapsed(view.kind === 'draft' ? view.elapsedMs : 0))
              : tr('The record being tracked will be deleted.')
          }
          confirmLabel={tr('Discard')}
          onCancel={closeDialog}
          onConfirm={() => {
            closeDialog()
            discard()
          }}
        />
      ) : null}
      {dialog?.type === 'conflict' && !dialog.picking
        ? createPortal(
            <div className="modal-backdrop" role="presentation" onClick={closeDialog}>
              <div
                className="modal"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="draft-conflict-title"
                onClick={(e) => e.stopPropagation()}
              >
                <h2 id="draft-conflict-title">{tr('A free timer is running')}</h2>
                <p className="confirm-message">
                  {view.kind === 'draft'
                    ? tr('{0} are not on any Item yet. ', formatElapsed(view.elapsedMs))
                    : ''}{tr('Save them on an item or discard them, then the new timer starts.')}</p>
                <div className="modal-actions">
                  <button type="button" className="ghost" onClick={closeDialog}>{tr('Cancel')}</button>
                  <button
                    type="button"
                    className="ghost danger"
                    onClick={() => {
                      const proceed = dialog.proceed
                      closeDialog()
                      clearDraft()
                      changed()
                      proceed()
                    }}
                  >{tr('Discard and start')}</button>
                  <button
                    type="button"
                    onClick={() => {
                      pauseDraft()
                      setDialog({ ...dialog, picking: true })
                    }}
                  >{tr('Save on an Item…')}</button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      {dialog?.type === 'conflict' && dialog.picking ? (
        <ItemPickerDialog
          title={tr('Which Item gets this time?')}
          subtitle={view.kind === 'draft' ? formatElapsed(view.elapsedMs) : undefined}
          confirmHint={tr('After saving, the new timer starts.')}
          onPick={(id) => {
            const proceed = dialog.proceed
            if (saveDraftOnItem(id)) {
              closeDialog()
              proceed()
            }
          }}
          onCancel={closeDialog}
        />
      ) : null}
    </>
  )

  const time = formatElapsed(view.kind === 'idle' ? 0 : view.elapsedMs)
  const live = view.kind !== 'idle' && view.running
  const dotClass = `shell-timer-dot${live ? ' live' : view.kind === 'idle' ? ' idle' : ' paused'}`

  const buttons = (
    <>
      {view.kind !== 'idle' ? (
        <>
          <button
            type="button"
            className="shell-timer-btn"
            onClick={view.running ? pause : resume}
            title={view.running ? tr('Pause') : tr('Resume')}
            aria-label={view.running ? tr('Pause') : tr('Resume')}
          >
            {view.running ? <IconPause className="kind-icon" /> : <IconTracking className="kind-icon" />}
          </button>
          <button
            type="button"
            className="shell-timer-btn primary"
            onClick={save}
            title={view.kind === 'draft' ? tr('Save on an Item') : tr('Stop and save')}
            aria-label={view.kind === 'draft' ? tr('Save on an Item') : tr('Stop and save')}
          >
            {view.kind === 'draft' ? '✓' : '■'}
          </button>
          {view.kind === 'draft' || view.running ? (
            <button
              type="button"
              className="shell-timer-btn danger"
              onClick={() => setDialog({ type: 'discard' })}
              title={tr('Discard')}
              aria-label={tr('Discard')}
            >
              <IconTrash className="kind-icon" />
            </button>
          ) : null}
        </>
      ) : null}
    </>
  )

  if (variant === 'pill') {
    return (
      <>
        <div className="shell-timer pill" role="group" aria-label={tr('Time tracker')}>
          {view.kind === 'idle' ? (
            <>
              <button
                type="button"
                className="shell-timer-btn primary record"
                onClick={startFree}
                title={tr('Start timer')}
                aria-label={tr('Start timer')}
              >
                <IconTracking className="kind-icon" />
              </button>
              {offerRow ?? (
                <>
                  <span className="muted small">{tr('Start timer')}</span>
                  <span className="shell-timer-time muted">{time}</span>
                </>
              )}
            </>
          ) : (
            <>
              <span className={dotClass} aria-hidden />
              <span className="shell-timer-time">{time}</span>
              {view.kind === 'linked' ? (
                <button type="button" className="linkish shell-timer-label" onClick={openSubject} title={view.context || view.title}>
                  {view.title}
                </button>
              ) : (
                <button
                  type="button"
                  className="shell-timer-chip"
                  onClick={() => setDialog({ type: 'assign' })}
                  title={view.itemId ? view.context : tr('Choose the Item')}
                >
                  {view.itemTitle || tr('No Item — choose')}
                </button>
              )}
              {buttons}
            </>
          )}
        </div>
        {dialogs}
      </>
    )
  }

  return (
    <>
      <div className="shell-timer row" role="group" aria-label={tr('Time tracker')}>
        {view.kind === 'idle' ? (
          <div className="shell-timer-line">
            <button
              type="button"
              className="shell-timer-btn primary record"
              onClick={startFree}
              title={tr('Start timer')}
              aria-label={tr('Start timer')}
            >
              <IconTracking className="kind-icon" />
            </button>
            <span className="shell-timer-idle-label muted small">{tr('Start timer')}</span>
            <span className="shell-timer-time muted">{time}</span>
          </div>
        ) : null}
        {offerRow ? <div className="shell-timer-line">{offerRow}</div> : null}
        {view.kind === 'idle' ? null : (
          <>
            <div className="shell-timer-line">
              <span className={dotClass} aria-hidden />
              <span className="shell-timer-time">{time}</span>
              {view.kind === 'linked' ? (
                <button type="button" className="linkish shell-timer-label" onClick={openSubject} title={view.title}>
                  {view.title}
                </button>
              ) : (
                <span className="shell-timer-label" />
              )}
              {buttons}
            </div>
            <div className="shell-timer-sub muted small">
              {view.kind === 'draft' ? (
                <button
                  type="button"
                  className="shell-timer-assign"
                  onClick={() => setDialog({ type: 'assign' })}
                >
                  {view.itemId
                    ? `${view.itemTitle}${view.context ? ` · ${view.context}` : ''}`
                    : tr('No Item yet — choose one')}
                </button>
              ) : (
                view.context
              )}
            </div>
          </>
        )}
      </div>
      {dialogs}
    </>
  )
}


