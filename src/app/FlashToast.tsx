import { useCallback, useRef, useState } from 'react'
import { revealInFolder } from '../db/desktopStore'
import { tr } from '../lib/i18n/tr'

type Flash = { message: string; path?: string }

/** A short message at the bottom of the window, and how to show one. */
export function useFlash() {
  const [shown, setShown] = useState<Flash | null>(null)
  const timer = useRef(0)

  const flash = useCallback((message: string, path?: string) => {
    window.clearTimeout(timer.current)
    setShown({ message, path })
    // Longer with a button to press.
    timer.current = window.setTimeout(() => setShown(null), path ? 8000 : 3200)
  }, [])

  return [shown && <FlashToast {...shown} />, flash] as const
}

function FlashToast({ message, path }: Flash) {
  return (
    <div className="flash-toast" role="status">
      <span className="flash-toast-message">{message}</span>
      {path ? (
        <button
          type="button"
          className="flash-toast-open"
          title={path}
          onClick={() => void revealInFolder(path)}
        >
          {tr('Open')}
        </button>
      ) : null}
    </div>
  )
}
