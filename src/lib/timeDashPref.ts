/** Persisted Time dashboard filters + view (local app prefs). */

export type TimePeriod = 'day' | 'week' | 'month' | 'year'
export type TimeViewMode = 'grid' | 'list'
export type TimeListMode = 'project' | 'tema' | 'day'

export type TimeDashPref = {
  accountId: string
  projectId: string
  temaId: string
  period: TimePeriod
  /** Local calendar anchor as YYYY-MM-DD (start of the selected period). */
  anchor: string
  view: TimeViewMode
  listMode: TimeListMode
}

const KEY = 'twice.timeDash.v1'

function todayYmd(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function defaultTimeDashPref(): TimeDashPref {
  return {
    accountId: '',
    projectId: '',
    temaId: '',
    period: 'week',
    anchor: todayYmd(),
    view: 'grid',
    listMode: 'project',
  }
}

function isPeriod(v: unknown): v is TimePeriod {
  return v === 'day' || v === 'week' || v === 'month' || v === 'year'
}

function isView(v: unknown): v is TimeViewMode {
  return v === 'grid' || v === 'list'
}

function isListMode(v: unknown): v is TimeListMode {
  return v === 'project' || v === 'tema' || v === 'day'
}

export function loadTimeDashPref(): TimeDashPref {
  const fallback = defaultTimeDashPref()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<TimeDashPref>
    return {
      accountId: typeof parsed.accountId === 'string' ? parsed.accountId : '',
      projectId: typeof parsed.projectId === 'string' ? parsed.projectId : '',
      temaId: typeof parsed.temaId === 'string' ? parsed.temaId : '',
      period: isPeriod(parsed.period) ? parsed.period : fallback.period,
      anchor:
        typeof parsed.anchor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.anchor)
          ? parsed.anchor
          : fallback.anchor,
      view: isView(parsed.view) ? parsed.view : fallback.view,
      listMode: isListMode(parsed.listMode) ? parsed.listMode : fallback.listMode,
    }
  } catch {
    return fallback
  }
}

export function saveTimeDashPref(pref: TimeDashPref): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(pref))
  } catch {
    /* ignore */
  }
}
