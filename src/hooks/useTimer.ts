import { useEffect, useReducer, useState } from 'react'
import { currentTimer, onTimerChange, type Timer } from '../lib/timer'

/** Counts the starts, pauses, stops… of the timer, wherever they come from. */
export function useTimerChanges(): number {
  const [changes, bump] = useReducer((n: number) => n + 1, 0)
  useEffect(() => onTimerChange(bump), [])
  return changes
}

/** The timer, read again each second while it runs. */
export function useTimer(): Timer | null {
  useTimerChanges()
  const [, setSecond] = useState(0)
  const timer = currentTimer()
  const running = timer?.running ?? false
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setSecond((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [running])
  return timer
}
