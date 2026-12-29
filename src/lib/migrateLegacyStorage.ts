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

migrateLegacyStorage()
