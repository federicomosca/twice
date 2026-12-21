const KEY = 'mtco.timeTrackingUi.v1'

/**
 * Show/hide all time-tracking UI (Time page, badges, tracker chrome).
 * Default on. Data and entries are kept when hidden.
 */
export function loadTimeTrackingUiPref(): boolean {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === '0' || raw === 'false') return false
    if (raw === '1' || raw === 'true') return true
  } catch {
    /* ignore */
  }
  return true
}
