import { useEffect, useState } from 'react'
import { useApp } from '../../app/AppContext'
import { currentVaultId } from '../../vault/current'
import { getItem } from '../../db/items'
import { getProject } from '../../db/projects'
import { lastWorkedItemId, type TimeSubject } from '../../db/time'
import { getTopic } from '../../db/topics'
import type { Item } from '../../db/types'
import { useTimer } from '../../hooks/useTimer'
import { formatElapsedLong } from '../../lib/duration'
import { tr } from '../../lib/i18n/tr'
import { dropResumeOffer, resumeOfferFor } from '../../lib/resumeOffer'
import {
  discardTimer,
  onFreeTimerInTheWay,
  pauseTimer,
  resumeTimer,
  saveFreeOn,
  startFree,
  startOn,
  stopLinked,
} from '../../lib/timer'
import { IconClose, IconPause, IconTracking, IconTrash } from '../common/KindIcons'
import { ShellTimerDialogs, type TimerQuestion } from './ShellTimerDialogs'

/** What the timer is on: its name, and where it is. */
function describe({ kind, id }: TimeSubject): { title: string; context: string } {
  if (kind === 'topic') {
    const topic = getTopic(id)
    const project = topic && getProject(topic.project_id)
    return { title: topic?.title.trim() || tr('Topic'), context: project?.name ?? '' }
  }
  const item = getItem(id)
  if (!item) return { title: tr('Item'), context: '' }
  const topic = item.topic_id ? getTopic(item.topic_id) : null
  const place = [getProject(item.project_id)?.name, topic?.title ?? tr('Quick Items')]
  return { title: item.title.trim() || tr('Item'), context: place.filter(Boolean).join(' › ') }
}

/** The Item to go on with, proposed when a vault opens and until any timer starts. */
function useResumeOffer(tracking: boolean): { item: Item | null; dismiss: () => void } {
  const [, setDismissed] = useState(false)
  const vaultId = currentVaultId()
  useEffect(() => {
    if (vaultId && tracking) dropResumeOffer(vaultId)
  }, [vaultId, tracking])

  const id = vaultId && !tracking ? resumeOfferFor(vaultId, lastWorkedItemId) : null
  const item = id ? getItem(id) : null
  return {
    item: item?.status === 'in_progress' ? item : null,
    dismiss: () => {
      if (vaultId) dropResumeOffer(vaultId)
      setDismissed(true)
    },
  }
}

/**
 * The timer always at hand: a `row` in the sidebar, a `pill` on top when the
 * sidebar shows icons only. It starts a free timer, and controls any other.
 */
export function ShellTimer({ variant }: { variant: 'row' | 'pill' }) {
  const { open, refresh, flash } = useApp()
  const timer = useTimer()
  const offer = useResumeOffer(timer !== null)
  const [question, setQuestion] = useState<TimerQuestion | null>(null)

  // The sidebar is always there: it is the one that asks.
  useEffect(
    () =>
      variant === 'row'
        ? onFreeTimerInTheWay((proceed) => setQuestion({ type: 'inTheWay', proceed }))
        : undefined,
    [variant],
  )

  const act = (change: () => void) => () => {
    change()
    refresh()
  }

  const saveOn = (itemId: string): boolean => {
    const time = formatElapsedLong(timer?.elapsedMs ?? 0)
    const saved = saveFreeOn(itemId)
    flash(
      saved
        ? tr('Saved {0} on “{1}”', time, getItem(itemId)?.title ?? tr('Item'))
        : tr('Could not save the time record'),
    )
    if (saved) refresh()
    return saved
  }

  const save = () => {
    if (timer?.kind !== 'free') return act(stopLinked)()
    pauseTimer()
    if (timer.elapsedMs < 1000) {
      flash(tr('Nothing to save: the timer had no time'))
      act(discardTimer)()
    } else if (timer.itemId && getItem(timer.itemId)) {
      saveOn(timer.itemId)
    } else {
      setQuestion({ type: 'save' })
    }
  }

  const subject: TimeSubject | null =
    timer?.kind === 'linked'
      ? timer.subject
      : timer?.itemId && getItem(timer.itemId)
        ? { kind: 'item', id: timer.itemId }
        : null
  const { title, context } = subject ? describe(subject) : { title: '', context: '' }

  const time = (
    <span className={`shell-timer-time${timer ? '' : ' muted'}`}>
      {formatElapsedLong(timer?.elapsedMs ?? 0)}
    </span>
  )
  const start = (
    <button
      type="button"
      className="shell-timer-btn primary record"
      onClick={act(startFree)}
      title={tr('Start timer')}
      aria-label={tr('Start timer')}
    >
      <IconTracking className="kind-icon" />
    </button>
  )
  const proposal = offer.item ? (
    <>
      <button
        type="button"
        className="linkish shell-timer-label one-line"
        onClick={() => open({ kind: 'item', id: offer.item!.id })}
        title={offer.item.title}
      >
        {offer.item.title}
      </button>
      <button
        type="button"
        className="shell-timer-resume"
        onClick={act(() => startOn({ kind: 'item', id: offer.item!.id }))}
      >{tr('Resume')}</button>
      <button
        type="button"
        className="shell-timer-btn"
        onClick={offer.dismiss}
        title={tr('Dismiss')}
        aria-label={tr('Dismiss')}
      >
        <IconClose className="kind-icon" />
      </button>
    </>
  ) : null

  const linkedTitle =
    timer?.kind === 'linked' ? (
      <button
        type="button"
        className="linkish shell-timer-label one-line"
        onClick={() => open(timer.subject)}
        title={variant === 'pill' ? context || title : title}
      >
        {title}
      </button>
    ) : null

  const pauseLabel = timer?.running ? tr('Pause') : tr('Resume')
  const saveLabel = timer?.kind === 'free' ? tr('Save on an Item') : tr('Stop and save')
  const dot = <span className={`shell-timer-dot ${timer?.running ? 'live' : 'paused'}`} aria-hidden />
  const controls = timer ? (
    <>
      <button
        type="button"
        className="shell-timer-btn"
        onClick={act(timer.running ? pauseTimer : resumeTimer)}
        title={pauseLabel}
        aria-label={pauseLabel}
      >
        {timer.running ? <IconPause className="kind-icon" /> : <IconTracking className="kind-icon" />}
      </button>
      <button
        type="button"
        className="shell-timer-btn primary"
        onClick={save}
        title={saveLabel}
        aria-label={saveLabel}
      >
        {timer.kind === 'free' ? '✓' : '■'}
      </button>
      {timer.kind === 'free' || timer.running ? (
        <button
          type="button"
          className="shell-timer-btn danger"
          onClick={() => setQuestion({ type: 'discard' })}
          title={tr('Discard')}
          aria-label={tr('Discard')}
        >
          <IconTrash className="kind-icon" />
        </button>
      ) : null}
    </>
  ) : null

  const pill = timer ? (
    <>
      {dot}
      {time}
      {linkedTitle ?? (
        <button
          type="button"
          className="shell-timer-chip one-line"
          onClick={() => setQuestion({ type: 'assign' })}
          title={subject ? context : tr('Choose the Item')}
        >
          {title || tr('No Item — choose')}
        </button>
      )}
      {controls}
    </>
  ) : (
    <>
      {start}
      {proposal ?? (
        <>
          <span className="muted small">{tr('Start timer')}</span>
          {time}
        </>
      )}
    </>
  )

  const row = timer ? (
    <>
      <div className="shell-timer-line">
        {dot}
        {time}
        {linkedTitle ?? <span className="shell-timer-label one-line" />}
        {controls}
      </div>
      <div className="shell-timer-sub one-line muted small">
        {timer.kind === 'linked' ? (
          context
        ) : (
          <button
            type="button"
            className="shell-timer-assign"
            onClick={() => setQuestion({ type: 'assign' })}
          >
            {subject ? [title, context].filter(Boolean).join(' · ') : tr('No Item yet — choose one')}
          </button>
        )}
      </div>
    </>
  ) : (
    <>
      <div className="shell-timer-line">
        {start}
        <span className="shell-timer-idle-label muted small">{tr('Start timer')}</span>
        {time}
      </div>
      {proposal ? <div className="shell-timer-line">{proposal}</div> : null}
    </>
  )

  return (
    <>
      <div className={`shell-timer ${variant}`} role="group" aria-label={tr('Time tracker')}>
        {variant === 'pill' ? pill : row}
      </div>
      {question ? (
        <ShellTimerDialogs
          question={question}
          timer={timer}
          onAsk={setQuestion}
          onSaveOn={saveOn}
          onDiscard={act(discardTimer)}
        />
      ) : null}
    </>
  )
}
