import { useCallback, useRef, useState } from 'react'

type Flash = { message: string; path?: string }

/** The short message at the bottom of the window (`FlashToast`), and how to show one. */
export function useFlash() {
  const [shown, setShown] = useState<Flash | null>(null)
  const timer = useRef(0)

  const flash = useCallback((message: string, path?: string) => {
    window.clearTimeout(timer.current)
    setShown({ message, path })
    // Longer with a button to press.
    timer.current = window.setTimeout(() => setShown(null), path ? 8000 : 3200)
  }, [])

  return [shown, flash] as const
}
