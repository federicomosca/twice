import { listWorkspaces } from './workspaces'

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

/** Machine-local, one for the app: it applies to every encrypted vault. */
const KEY = 'twice.autoLock.v2'
/** Up to 2.6.2 each vault had its own. Left in place, for a downgrade. */
const legacyKey = (workspaceId: string) => `twice.autoLock.v1.${workspaceId}`

const OFF: AutoLockPref = { onWindowsLock: false, idleMinutes: 0 }

function parse(raw: string | null): AutoLockPref | null {
  if (!raw) return null
  try {
    const o = JSON.parse(raw)
    return {
      onWindowsLock: o.onWindowsLock === true,
      idleMinutes: IDLE_MINUTES.includes(o.idleMinutes) ? o.idleMinutes : 0,
    }
  } catch {
    return null
  }
}

/** The strictest of the vaults, so that nobody ends up less protected. */
function fromVaults(): AutoLockPref | null {
  const all = listWorkspaces()
    .map((w) => parse(localStorage.getItem(legacyKey(w.id))))
    .filter((pref) => pref !== null)
  if (all.length === 0) return null
  const minutes = all.map((pref) => pref.idleMinutes).filter((m) => m > 0)
  return {
    onWindowsLock: all.some((pref) => pref.onWindowsLock),
    idleMinutes: minutes.length ? Math.min(...minutes) : 0,
  }
}

export function loadAutoLockPref(): AutoLockPref {
  try {
    const saved = parse(localStorage.getItem(KEY))
    if (saved) return saved
    const migrated = fromVaults()
    if (!migrated) return { ...OFF }
    // Kept at once: deleting a vault later must not change it.
    localStorage.setItem(KEY, JSON.stringify(migrated))
    return migrated
  } catch {
    return { ...OFF }
  }
}

export function saveAutoLockPref(patch: Partial<AutoLockPref>): void {
  const next = { ...loadAutoLockPref(), ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
  notifySecurityChanged()
}
