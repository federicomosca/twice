import { tr } from '../../lib/i18n/tr'
import { Dialog } from './Dialog'

type Props = {
  onBackground: () => void
  onQuit: () => void
  onCancel: () => void
}

/** The first time the window is closed: stay next to the clock, or quit? */
export function CloseBehaviorDialog({ onBackground, onQuit, onCancel }: Props) {
  return (
    <Dialog
      alert
      title={tr('Keep running in the background?')}
      message={tr('Closing the window can hide TWICE to the system tray, or quit the app completely. Your choice is remembered — change it anytime in Settings.')}
      onClose={onCancel}
      onSubmit={onBackground}
      actions={
        <>
          <button type="button" className="ghost" onClick={onCancel}>{tr('Cancel')}</button>
          <button type="button" className="ghost" onClick={onQuit}>{tr('Quit')}</button>
          <button type="submit" autoFocus>{tr('Keep in background')}</button>
        </>
      }
    />
  )
}
