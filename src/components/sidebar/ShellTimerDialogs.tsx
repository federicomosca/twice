import { formatElapsedLong } from '../../lib/duration'
import { tr } from '../../lib/i18n/tr'
import { assignFree, pauseTimer, type Timer } from '../../lib/timer'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { Dialog } from '../dialogs/Dialog'
import { ItemPickerDialog } from '../dialogs/ItemPickerDialog'

export type TimerQuestion =
  /** Which Item gets the time? `proceed` runs once it is saved. */
  | { type: 'save'; proceed?: () => void }
  /** Which Item is this timer for? */
  | { type: 'assign' }
  | { type: 'discard' }
  /** Another timer wants to start while a free one is open. */
  | { type: 'inTheWay'; proceed: () => void }

type Props = {
  question: TimerQuestion
  timer: Timer | null
  /** Go on with another question, or close. */
  onAsk: (question: TimerQuestion | null) => void
  onSaveOn: (itemId: string) => boolean
  onDiscard: () => void
}

/** The questions of the timer in the sidebar. */
export function ShellTimerDialogs({ question, timer, onAsk, onSaveOn, onDiscard }: Props) {
  const close = () => onAsk(null)
  const time = timer?.kind === 'free' ? formatElapsedLong(timer.elapsedMs) : undefined

  switch (question.type) {
    case 'save':
      return (
        <ItemPickerDialog
          title={tr('Which Item gets this time?')}
          subtitle={time}
          confirmHint={
            question.proceed
              ? tr('After saving, the new timer starts.')
              : tr('Cancel keeps the timer paused: nothing is lost.')
          }
          onPick={(id) => {
            if (!onSaveOn(id)) return
            close()
            question.proceed?.()
          }}
          onCancel={close}
        />
      )
    case 'assign':
      return (
        <ItemPickerDialog
          title={tr('Track this time on…')}
          onPick={(id) => {
            assignFree(id)
            close()
          }}
          onCancel={close}
        />
      )
    case 'discard':
      return (
        <ConfirmDialog
          title={time ? tr('Discard this timer?') : tr('Delete the running record?')}
          message={
            time
              ? tr('The {0} tracked so far will be lost.', time)
              : tr('The record being tracked will be deleted.')
          }
          confirmLabel={tr('Discard')}
          onCancel={close}
          onConfirm={() => {
            close()
            onDiscard()
          }}
        />
      )
    case 'inTheWay':
      return (
        <Dialog
          alert
          title={tr('A free timer is running')}
          message={
            (time ? tr('{0} are not on any Item yet. ', time) : '') +
            tr('Save them on an item or discard them, then the new timer starts.')
          }
          onClose={close}
          onSubmit={() => {
            pauseTimer()
            onAsk({ type: 'save', proceed: question.proceed })
          }}
          actions={
            <>
              <button type="button" className="ghost" onClick={close}>
                {tr('Cancel')}
              </button>
              <button
                type="button"
                className="ghost danger"
                onClick={() => {
                  close()
                  onDiscard()
                  question.proceed()
                }}
              >
                {tr('Discard and start')}
              </button>
              <button type="submit">{tr('Save on an Item…')}</button>
            </>
          }
        />
      )
  }
}
