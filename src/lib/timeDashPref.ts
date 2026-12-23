/** What the Time page was last showing (local app prefs). */

export type TimePeriod = 'week' | 'month' | 'year'
export type TimeGroup = 'account' | 'project' | 'tema'

export type TimeDashPref = {
  period: TimePeriod
  group: TimeGroup
}

const KEY = 'twice.timeDash.v2'

export function loadTimeDashPref(): TimeDashPref {
  let saved: Partial<TimeDashPref> = {}
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch {
    /* fall back to the defaults */
  }
  const { period, group } = saved
  return {
    period: period === 'month' || period === 'year' ? period : 'week',
    group: group === 'account' || group === 'tema' ? group : 'project',
  }
}

export function saveTimeDashPref(pref: TimeDashPref): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(pref))
  } catch {
    /* ignore */
  }
}
