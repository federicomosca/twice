/**
 * The choices kept on this computer, as older versions wrote them. You do not need
 * it to understand the app: `main.tsx` runs it first, and it changes them once.
 */

/** Names of pages, shortcuts and records up to 3.2.0, as saved in the choices below. */
const RENAMED: Record<string, string> = {
  schematic: 'pickup',
  tema: 'topic',
  manual: 'knowledge',
  lessons: 'books',
  sals: 'progress',
  sal: 'progress',
  workspaces: 'vaults',
}
const RENAMED_KEYS = {
  'twice.temaNotesOpen.v1': 'twice.topicNotesOpen.v1',
  'twice.workspaceMode.v1': 'twice.vaultMode.v1',
}
/** The last page of each vault, the shortcuts, the Time page, the timer, the “?” already opened. */
const HOLDS_NAMES =
  /^twice\.(lastPage\.v1\..+|defaultPage\.v1|shortcuts\.v1|timeDash\.v2|timerSession\.v1|pageHelpSeen\.v1)$/

/** Give the choices saved up to 3.2.0 the names of today. Doing it again changes nothing. */
export function renameStoredNames(): void {
  try {
    // A GitHub token that the first versions needed for updates.
    localStorage.removeItem('twice.updater.githubToken')
    for (const [old, key] of Object.entries(RENAMED_KEYS)) {
      const value = localStorage.getItem(old)
      if (value === null) continue
      if (localStorage.getItem(key) === null) localStorage.setItem(key, value)
      localStorage.removeItem(old)
    }
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '')
    for (const key of keys.filter((k) => HOLDS_NAMES.test(k))) {
      const value = localStorage.getItem(key) ?? ''
      // A page alone, or the names between quotes in a JSON.
      const renamed = RENAMED[value] ?? value.replace(/"(\w+)"/g, (all, name) =>
        RENAMED[name] ? `"${RENAMED[name]}"` : all,
      )
      if (renamed !== value) localStorage.setItem(key, renamed)
    }
  } catch {
    // Storage unavailable: nothing to rename.
  }
}

renameStoredNames()
