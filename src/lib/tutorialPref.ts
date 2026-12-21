const KEY = 'twice.tutorial.v1'

/** Fired to (re)start the guided tour from anywhere (e.g. Settings). */
export const TUTORIAL_START_EVENT = 'twice-tutorial-start'

export type TutorialPref = 'done' | 'skipped'

export function loadTutorialPref(): TutorialPref | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === 'done' || raw === 'skipped') return raw
  } catch {
    /* ignore */
  }
  return null
}

export function saveTutorialPref(value: TutorialPref | null): void {
  try {
    if (value == null) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, value)
  } catch {
    /* ignore */
  }
}

/** Ask the app shell to start the tour (clears the "seen" flag first). */
export function requestTutorialStart(): void {
  saveTutorialPref(null)
  window.dispatchEvent(new Event(TUTORIAL_START_EVENT))
}
