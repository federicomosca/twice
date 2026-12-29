/**
 * A choice of the user kept on this computer (in `localStorage`), not in the
 * vault. In a component read it with `usePref`, elsewhere with `load`.
 */
export type Pref<T> = {
  load: () => T
  save: (value: T) => void
  /** Called after each `save`. Returns how to stop. */
  subscribe: (listener: () => void) => () => void
}

/**
 * `parse` receives what is stored, or null, and must accept anything: it can
 * come from another version. `format` is its opposite.
 */
export function pref<T>(
  key: string,
  parse: (stored: string | null) => T,
  format: (value: T) => string = String,
): Pref<T> {
  const listeners = new Set<() => void>()
  return {
    load() {
      try {
        return parse(localStorage.getItem(key))
      } catch {
        return parse(null)
      }
    },
    save(value) {
      try {
        localStorage.setItem(key, format(value))
      } catch {
        /* The storage is full or blocked: the choice lasts until the app closes. */
      }
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export function boolPref(key: string, fallback: boolean): Pref<boolean> {
  return pref(
    key,
    (stored) => {
      if (stored === '1' || stored === 'true') return true
      if (stored === '0' || stored === 'false') return false
      return fallback
    },
    (on) => (on ? '1' : '0'),
  )
}

/** One of `options`. */
export function choicePref<T extends string | number>(
  key: string,
  options: readonly T[],
  fallback: T,
): Pref<T> {
  return pref(key, (stored) => options.find((option) => String(option) === stored) ?? fallback)
}

/** An object, as JSON: `read` picks the good fields from what was stored. */
export function jsonPref<T>(key: string, read: (stored: Partial<T>) => T): Pref<T> {
  return pref(
    key,
    (stored) => {
      let value: unknown
      try {
        value = JSON.parse(stored ?? '{}')
      } catch {
        value = null
      }
      return read(value && typeof value === 'object' ? (value as Partial<T>) : {})
    },
    JSON.stringify,
  )
}

/** The fields of `stored` with the type they have in `defaults`; the others take the default. */
export function withDefaults<T extends object>(defaults: T, stored: Partial<T>): T {
  const result = { ...defaults }
  for (const key of Object.keys(defaults) as (keyof T)[]) {
    const value = stored[key]
    const fallback = defaults[key]
    const sameType =
      fallback === null
        ? value === null || typeof value === 'string'
        : typeof value === typeof fallback && Array.isArray(value) === Array.isArray(fallback)
    if (value !== undefined && sameType) result[key] = value as T[keyof T]
  }
  return result
}
