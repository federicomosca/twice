/**
 * The app used to be called "mtco": its localStorage keys started with `mtco.`.
 * Copy each one to `twice.` once, before anything reads storage (this module is
 * the first import of main.tsx). Old keys stay as a safety copy, except the
 * browser vault dumps, which are large: they are moved to avoid doubling the
 * storage quota.
 */
const OLD = 'mtco.'
const NEW = 'twice.'

function isDumpKey(key: string): boolean {
  return /\.sqlite\.v[45]$/.test(key)
}

export function migrateLegacyStorage(): void {
  try {
    // A GitHub token that the first versions needed for updates.
    localStorage.removeItem('twice.updater.githubToken')
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith(OLD)) keys.push(k)
    }
    for (const oldKey of keys) {
      const newKey = NEW + oldKey.slice(OLD.length)
      if (localStorage.getItem(newKey) !== null) continue
      const value = localStorage.getItem(oldKey)
      if (value === null) continue
      try {
        localStorage.setItem(newKey, value)
        if (isDumpKey(oldKey) && localStorage.getItem(newKey) === value) {
          localStorage.removeItem(oldKey)
        }
      } catch {
        // Quota: keep the old key; the app starts without this entry.
      }
    }
  } catch {
    // Storage unavailable (private mode): nothing to migrate.
  }
}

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

migrateLegacyStorage()
renameStoredNames()
