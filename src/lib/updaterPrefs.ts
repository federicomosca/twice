const STARTUP_KEY = 'twice.updater.checkOnStartup'
/** Legacy key — cleared on load so old PATs are not left in localStorage. */
const TOKEN_KEY = 'twice.updater.githubToken'

export function loadCheckOnStartup(): boolean {
  try {
    // Drop any leftover private-repo PAT from older builds.
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
  try {
    return localStorage.getItem(STARTUP_KEY) === '1'
  } catch {
    return false
  }
}

export function saveCheckOnStartup(enabled: boolean): void {
  try {
    localStorage.setItem(STARTUP_KEY, enabled ? '1' : '0')
  } catch {
    /* ignore */
  }
}
