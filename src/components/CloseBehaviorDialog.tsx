import { useEffect, useRef } from 'react'
import { tr } from '../lib/i18n/tr'

type Props = {
  onBackground: () => void
  onQuit: () => void
  onCancel: () => void
}

/** First window-close prompt: keep in tray vs quit fully. */
export function CloseBehaviorDialog({
  onBackground,
  onQuit,
  onCancel,
}: Props) {
  const backgroundRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    backgroundRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="close-behavior-title"
        aria-describedby="close-behavior-body"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="close-behavior-title">{tr('Keep running in the background?')}</h2>
        <p id="close-behavior-body" className="confirm-message">{tr('Closing the window can hide TWICE to the system tray, or quit the app completely. Your choice is remembered — change it anytime in Settings.')}</p>
        <div className="modal-actions">
          <button type="button" className="ghost" onClick={onCancel}>{tr('Cancel')}</button>
          <button type="button" className="ghost" onClick={onQuit}>{tr('Quit')}</button>
          <button
            ref={backgroundRef}
            type="button"
            onClick={onBackground}
          >{tr('Keep in background')}</button>
        </div>
      </div>
    </div>
  )
}
