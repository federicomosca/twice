import { IDLE_MINUTES } from './appPrefs'
import { pref } from './pref'
import { listWorkspaces } from './workspaces'

/** When every encrypted vault locks by itself; 0 minutes = never. */
export type AutoLock = {
  onWindowsLock: boolean
  idleMinutes: number
}

const KEY = 'twice.autoLock.v2'

function parse(stored: string | null): AutoLock | null {
  if (!stored) return null
  try {
    const { onWindowsLock, idleMinutes } = JSON.parse(stored)
    return {
      onWindowsLock: onWindowsLock === true,
      idleMinutes: IDLE_MINUTES.includes(idleMinutes) ? idleMinutes : 0,
    }
  } catch {
    return null
  }
}

/**
 * Up to 2.6.2 each vault had its own: take the strictest, so that nobody ends up
 * less protected, and keep it at once, as a vault can be deleted later.
 */
function fromVaults(): AutoLock {
  const all = listWorkspaces()
    .map((w) => parse(localStorage.getItem(`twice.autoLock.v1.${w.id}`)))
    .filter((saved) => saved !== null)
  const minutes = all.map((saved) => saved.idleMinutes).filter((m) => m > 0)
  const strictest = {
    onWindowsLock: all.some((saved) => saved.onWindowsLock),
    idleMinutes: minutes.length ? Math.min(...minutes) : 0,
  }
  if (all.length) localStorage.setItem(KEY, JSON.stringify(strictest))
  return strictest
}

export const autoLockPref = pref<AutoLock>(
  KEY,
  (stored) => parse(stored) ?? fromVaults(),
  JSON.stringify,
)
