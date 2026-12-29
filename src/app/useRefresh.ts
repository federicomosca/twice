import { useCallback, useEffect, useRef, useState } from 'react'

/** Without a key for this long, the typing has paused. */
const TYPING_PAUSE_MS = 300

/**
 * Reading the vault again after a change. While the user is typing it waits for
 * a pause: each key is already in the vault, and its field shows it by itself.
 */
export function useRefresh() {
  /** Changes at each `refresh`. */
  const [tick, setTick] = useState(0)
  const isTyping = useRef(false)
  const waiting = useRef<number | null>(null)

  const stopWaiting = useCallback(() => {
    if (waiting.current != null) clearTimeout(waiting.current)
    waiting.current = null
  }, [])
  useEffect(() => stopWaiting, [stopWaiting])

  const readAgain = useCallback(() => {
    stopWaiting()
    setTick((n) => n + 1)
  }, [stopWaiting])

  const refresh = useCallback(() => {
    if (!isTyping.current) return readAgain()
    stopWaiting()
    waiting.current = window.setTimeout(readAgain, TYPING_PAUSE_MS)
  }, [readAgain, stopWaiting])

  /** Run the change made by a key: its `refresh` waits. */
  const typing = useCallback((change: () => void) => {
    isTyping.current = true
    try {
      change()
    } finally {
      isTyping.current = false
    }
  }, [])

  /** The user left the field: what comes next must start from fresh data. */
  const endTyping = useCallback(() => {
    if (waiting.current != null) readAgain()
  }, [readAgain])

  return { tick, refresh, typing, endTyping }
}
