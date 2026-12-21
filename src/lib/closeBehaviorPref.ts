/** Window close behavior for the desktop shell (tray vs quit). */

export type CloseBehavior = 'background' | 'quit'

const KEY = 'twice.closeBehavior.v1'
const EVENT = 'twice-close-behavior-change'

/** `null` = never chosen — first close prompts. */
export function loadCloseBehaviorPref(): CloseBehavior | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === 'background' || raw === 'quit') return raw
  } catch {
    // ignore
  }
  return null
}

export function saveCloseBehaviorPref(behavior: CloseBehavior): void {
  try {
    localStorage.setItem(KEY, behavior)
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(EVENT))
  }
}

export const CLOSE_BEHAVIOR_CHANGE_EVENT = EVENT
