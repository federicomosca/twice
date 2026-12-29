import { useRef, useState } from 'react'
import { useApp } from '../../app/AppContext'
import { listTimeEntriesFor, type TimeSubject } from '../../db/timeAndActivity'
import { useTimer } from '../../hooks/useTimer'
import { formatElapsed } from '../../lib/duration'
import { tr } from '../../lib/i18n/tr'
import {
  pauseTimer,
  resumeTimer,
  sameSubject,
  startOn,
  stopLinked,
  withoutFreeTimer,
} from '../../lib/timer'
import { IconPause, IconTracking } from '../common/KindIcons'
import { TimeLog } from './TimeLog'

/**
 * The timer of an Item or a Topic, with the log of its time. Give it a `key`:
 * the log closes when the page changes.
 */
export function TimeTracker({ subject }: { subject: TimeSubject }) {
  const { refresh } = useApp()
  const any = useTimer()
  const timer = any?.kind === 'linked' && sameSubject(any.subject, subject) ? any : null
  const paused = timer !== null && !timer.running
  const [log, setLog] = useState<'closed' | 'open' | 'adding'>('closed')
  const section = useRef<HTMLElement>(null)
  const entries = listTimeEntriesFor(subject)

  const act = (change: () => void) => () => {
    change()
    refresh()
  }

  const Glyph = paused ? IconPause : IconTracking
  return (
    <section ref={section} className="timer-section" aria-label={tr('Time tracker')}>
      <div className="props-head">
        <span>{tr('Time tracker')}</span>
        {entries.length > 0 ? (
          <button
            type="button"
            className="timer-log-toggle"
            onClick={() => setLog(log === 'open' ? 'closed' : 'open')}
            aria-expanded={log === 'open'}
          >
            {log === 'open' ? tr('Hide') : tr('Show')}{tr(' log')}
          </button>
        ) : null}
      </div>
      <div className={`timer-row${timer?.running ? ' running' : ''}${paused ? ' paused' : ''}`}>
        <span
          className={`timer-glyph${timer?.running ? ' on' : ''}${paused ? ' paused' : ''}`}
          aria-hidden
        >
          <Glyph className="timer-icon" />
        </span>
        <span
          className={`timer-elapsed${timer?.running ? ' live' : ''}${paused ? ' paused' : ''}`}
          aria-live="polite"
          aria-atomic="true"
        >
          {formatElapsed(timer?.elapsedMs ?? 0)}
        </span>
        {paused ? <span className="timer-status-label">{tr('Paused')}</span> : null}
        <div className="timer-controls">
          {!timer ? (
            <button
              type="button"
              className="ghost timer-toggle"
              onClick={() => withoutFreeTimer(act(() => startOn(subject)))}
              title={tr('Start timer')}
            >
              <IconTracking className="kind-icon" />{tr('Start')}</button>
          ) : timer.running ? (
            <button
              type="button"
              className="ghost timer-toggle timer-on"
              onClick={act(pauseTimer)}
              title={tr('Pause timer')}
            >
              <IconPause className="kind-icon" />{tr('Pause')}</button>
          ) : (
            <button
              type="button"
              className="ghost timer-toggle timer-paused"
              onClick={act(resumeTimer)}
              title={tr('Resume timer')}
            >
              <IconTracking className="kind-icon" />{tr('Resume')}</button>
          )}
          {timer ? (
            <button
              type="button"
              className="ghost"
              onClick={act(stopLinked)}
              title={tr('Stop timer')}
            >{tr('Stop')}</button>
          ) : (
            // A past entry is added only while no timer is on.
            <button
              type="button"
              className="ghost"
              onClick={() => setLog('adding')}
              disabled={log === 'adding'}
              title={tr('Add a past time entry')}
            >{tr('Add entry')}</button>
          )}
        </div>
      </div>
      {log !== 'closed' && (entries.length > 0 || log === 'adding') ? (
        <TimeLog
          subject={subject}
          entries={entries}
          adding={log === 'adding'}
          beside={section}
          onAdded={() => setLog('open')}
          onClose={() => setLog('closed')}
        />
      ) : null}
    </section>
  )
}
