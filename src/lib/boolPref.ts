/** A persisted on/off setting in `localStorage` ('1'/'0'; 'true'/'false' also read). */
export type BoolPref = {
  load: () => boolean
  save: (on: boolean) => void
  /** Window event fired by `useBoolPref` when the value changes. */
  event: string
}

export function boolPref(key: string, fallback: boolean): BoolPref {
  return {
    event: `twice-pref-change:${key}`,
    load() {
      try {
        const raw = localStorage.getItem(key)
        if (raw === '1' || raw === 'true') return true
        if (raw === '0' || raw === 'false') return false
      } catch {
        /* ignore */
      }
      return fallback
    },
    save(on) {
      try {
        localStorage.setItem(key, on ? '1' : '0')
      } catch {
        /* ignore */
      }
    },
  }
}
