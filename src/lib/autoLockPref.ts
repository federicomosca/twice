import { getActiveWorkspaceId } from './workspaces'

/** 0 = never lock for inactivity. */
export const IDLE_MINUTES = [0, 1, 3, 5, 15, 30, 60] as const

export type AutoLockPref = {
  onWindowsLock: boolean
  idleMinutes: number
}

/** Fired when encryption or the lock settings change. */
export const SECURITY_CHANGED = 'twice-security-changed'

export function notifySecurityChanged(): void {
  window.dispatchEvent(new Event(SECURITY_CHANGED))
}

/** Machine-local, per vault. */
function keyFor(workspaceId: string): string {
  return `twice.autoLock.v1.${workspaceId}`
}

export function loadAutoLockPref(
  workspaceId = getActiveWorkspaceId(),
): AutoLockPref {
  try {
    const o = JSON.parse(localStorage.getItem(keyFor(workspaceId)) ?? '{}')
    return {
      onWindowsLock: o.onWindowsLock === true,
      idleMinutes: IDLE_MINUTES.includes(o.idleMinutes) ? o.idleMinutes : 0,
    }
  } catch {
    return { onWindowsLock: false, idleMinutes: 0 }
  }
}

export function saveAutoLockPref(patch: Partial<AutoLockPref>): void {
  const next = { ...loadAutoLockPref(), ...patch }
  try {
    localStorage.setItem(keyFor(getActiveWorkspaceId()), JSON.stringify(next))
  } catch {
    /* ignore */
  }
  notifySecurityChanged()
}
