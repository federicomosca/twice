import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { TreeAccount, TreeProject } from '../db/types'
import {
  formatTrackedDuration,
  listTimeEntriesInRange,
  timeEntryMs,
  type TimeEntry,
} from '../db/timeAndActivity'
import { formatDate, formatLocalDate, monthAbbr } from '../lib/formatDate'
import {
  loadTimeDashPref,
  saveTimeDashPref,
  type TimeDashPref,
  type TimeListMode,
  type TimePeriod,
  type TimeViewMode,
} from '../lib/timeDashPref'
import { tr } from '../lib/i18n/tr'

type Props = {
  tree: TreeAccount[]
  unassignedProjects?: TreeProject[]
  /** When false, hide the Account filter (solo workspace). */
  accountsEnabled?: boolean
  onOpenProject: (projectId: string) => void
  onOpenItem?: (itemId: string) => void
  onOpenTema?: (temaId: string) => void
  onBack: () => void
}

type EntryLoc = {
  title: string
  projectId: string
  projectName: string
  accountId: string
  accountName: string
  accountColor: string
  temaId: string | null
  temaTitle: string
  /** Open item when set; otherwise open tema. */
  open: { kind: 'item'; id: string } | { kind: 'tema'; id: string }
}

type TemaBucket = {
  key: string
  projectId: string
  projectName: string
  accountName: string
  accountColor: string
  temaTitle: string
  ms: number
  days: number
}

type ProjectBucket = {
  projectId: string
  projectName: string
  accountName: string
  accountColor: string
  ms: number
  days: number
}

type AccountSeg = { accountId: string; color: string; name: string; ms: number }

type GridBucket = {
  key: string
  label: string
  sublabel?: string
  /** Inclusive local start for drill. */
  start: Date
  /** Exclusive local end for drill. */
  end: Date
  ms: number
  segments: AccountSeg[]
  /** Calendar placeholder outside selected month. */
  muted?: boolean
}

const PERIODS: { id: TimePeriod; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
]

const LIST_MODES: { id: TimeListMode; label: string }[] = [
  { id: 'project', label: 'By project' },
  { id: 'tema', label: 'By Topic' },
  { id: 'day', label: 'By day' },
]

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y!, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0)
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0)
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

function startOfWeek(d: Date): Date {
  const x = startOfDay(d)
  const monOffset = (x.getDay() + 6) % 7
  return addDays(x, -monOffset)
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0)
}

function startOfYear(d: Date): Date {
  return new Date(d.getFullYear(), 0, 1, 0, 0, 0, 0)
}

/** Match stored timer ISO (UTC wall without Z). */
function toStorageIso(d: Date): string {
  return d.toISOString().slice(0, 19)
}

function periodBounds(period: TimePeriod, anchorYmd: string): { start: Date; end: Date } {
  const anchor = parseYmd(anchorYmd)
  if (period === 'day') {
    const start = startOfDay(anchor)
    return { start, end: addDays(start, 1) }
  }
  if (period === 'week') {
    const start = startOfWeek(anchor)
    return { start, end: addDays(start, 7) }
  }
  if (period === 'month') {
    const start = startOfMonth(anchor)
    return { start, end: new Date(start.getFullYear(), start.getMonth() + 1, 1) }
  }
  const start = startOfYear(anchor)
  return { start, end: new Date(start.getFullYear() + 1, 0, 1) }
}

function normalizeAnchor(period: TimePeriod, anchorYmd: string): string {
  const { start } = periodBounds(period, anchorYmd)
  return ymd(start)
}

function formatPeriodHeading(period: TimePeriod, start: Date, end: Date): string {
  if (period === 'day') {
    return formatLocalDate(start)
  }
  if (period === 'week') {
    const last = addDays(end, -1)
    return `${formatLocalDate(start)} – ${formatLocalDate(last)}`
  }
  if (period === 'month') {
    const mon = monthAbbr(start.getMonth())
    return `${start.getFullYear()} ${mon}`
  }
  return String(start.getFullYear())
}

function indexProjectEntries(
  byItem: Map<string, EntryLoc>,
  byTema: Map<string, EntryLoc>,
  project: TreeProject,
  accountId: string,
  accountName: string,
  accountColor: string,
) {
  for (const tema of project.temi) {
    byTema.set(tema.id, {
      title: tema.title,
      projectId: project.id,
      projectName: project.name,
      accountId,
      accountName,
      accountColor,
      temaId: tema.id,
      temaTitle: tema.title,
      open: { kind: 'tema', id: tema.id },
    })
    for (const item of tema.items) {
      byItem.set(item.id, {
        title: item.title,
        projectId: project.id,
        projectName: project.name,
        accountId,
        accountName,
        accountColor,
        temaId: tema.id,
        temaTitle: tema.title,
        open: { kind: 'item', id: item.id },
      })
    }
  }
  for (const item of project.looseItems) {
    byItem.set(item.id, {
      title: item.title,
      projectId: project.id,
      projectName: project.name,
      accountId,
      accountName,
      accountColor,
      temaId: null,
      temaTitle: tr('Quick Items'),
      open: { kind: 'item', id: item.id },
    })
  }
}

function buildEntryIndexes(
  tree: TreeAccount[],
  unassigned: TreeProject[] = [],
): {
  byItem: Map<string, EntryLoc>
  byTema: Map<string, EntryLoc>
} {
  const byItem = new Map<string, EntryLoc>()
  const byTema = new Map<string, EntryLoc>()
  for (const account of tree) {
    for (const project of account.projects) {
      indexProjectEntries(
        byItem,
        byTema,
        project,
        account.id,
        account.name,
        account.color,
      )
    }
  }
  for (const project of unassigned) {
    indexProjectEntries(byItem, byTema, project, '', '', '#5c6b7a')
  }
  return { byItem, byTema }
}

function resolveEntryLoc(
  entry: TimeEntry,
  byItem: Map<string, EntryLoc>,
  byTema: Map<string, EntryLoc>,
): EntryLoc | null {
  if (entry.item_id) return byItem.get(entry.item_id) ?? null
  if (entry.tema_id) return byTema.get(entry.tema_id) ?? null
  return null
}

function dayKeyLocal(iso: string): string {
  const raw = /Z$|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`
  const d = new Date(raw)
  if (!Number.isFinite(d.getTime())) return iso.slice(0, 10)
  return ymd(d)
}

function formatDays(n: number): string {
  return `${n} ${tr(n === 1 ? 'day' : 'days')}`
}

function filterEntries(
  entries: TimeEntry[],
  byItem: Map<string, EntryLoc>,
  byTema: Map<string, EntryLoc>,
  pref: Pick<TimeDashPref, 'accountId' | 'projectId' | 'temaId'>,
): TimeEntry[] {
  return entries.filter((entry) => {
    const loc = resolveEntryLoc(entry, byItem, byTema)
    if (!loc) return false
    if (pref.accountId && loc.accountId !== pref.accountId) return false
    if (pref.projectId && loc.projectId !== pref.projectId) return false
    if (pref.temaId) {
      if (pref.temaId === '__loose__') {
        if (loc.temaId !== null) return false
      } else if (loc.temaId !== pref.temaId) {
        return false
      }
    }
    return true
  })
}

function aggregateTema(
  entries: TimeEntry[],
  byItem: Map<string, EntryLoc>,
  byTema: Map<string, EntryLoc>,
): TemaBucket[] {
  const map = new Map<
    string,
    Omit<TemaBucket, 'days'> & { daySet: Set<string> }
  >()
  const now = Date.now()
  for (const entry of entries) {
    const loc = resolveEntryLoc(entry, byItem, byTema)
    if (!loc) continue
    const key = `${loc.projectId}::${loc.temaId ?? 'loose'}`
    const ms = timeEntryMs(entry, now)
    if (ms <= 0) continue
    const day = dayKeyLocal(entry.started_at)
    const prev = map.get(key)
    if (prev) {
      prev.ms += ms
      prev.daySet.add(day)
    } else {
      map.set(key, {
        key,
        projectId: loc.projectId,
        projectName: loc.projectName,
        accountName: loc.accountName,
        accountColor: loc.accountColor,
        temaTitle: loc.temaTitle,
        ms,
        daySet: new Set([day]),
      })
    }
  }
  return [...map.values()]
    .map(({ daySet, ...rest }) => ({ ...rest, days: daySet.size }))
    .sort((a, b) => b.ms - a.ms || a.projectName.localeCompare(b.projectName))
}

function aggregateProject(
  entries: TimeEntry[],
  byItem: Map<string, EntryLoc>,
  byTema: Map<string, EntryLoc>,
): ProjectBucket[] {
  const map = new Map<
    string,
    Omit<ProjectBucket, 'days'> & { daySet: Set<string> }
  >()
  const now = Date.now()
  for (const entry of entries) {
    const loc = resolveEntryLoc(entry, byItem, byTema)
    if (!loc) continue
    const ms = timeEntryMs(entry, now)
    if (ms <= 0) continue
    const day = dayKeyLocal(entry.started_at)
    const prev = map.get(loc.projectId)
    if (prev) {
      prev.ms += ms
      prev.daySet.add(day)
    } else {
      map.set(loc.projectId, {
        projectId: loc.projectId,
        projectName: loc.projectName,
        accountName: loc.accountName,
        accountColor: loc.accountColor,
        ms,
        daySet: new Set([day]),
      })
    }
  }
  return [...map.values()]
    .map(({ daySet, ...rest }) => ({ ...rest, days: daySet.size }))
    .sort(
      (a, b) =>
        b.days - a.days ||
        b.ms - a.ms ||
        a.projectName.localeCompare(b.projectName),
    )
}

function entryInBucket(entry: TimeEntry, start: Date, end: Date): boolean {
  const raw = /Z$|[+-]\d{2}:?\d{2}$/.test(entry.started_at)
    ? entry.started_at
    : `${entry.started_at}Z`
  const t = Date.parse(raw)
  if (!Number.isFinite(t)) return false
  return t >= start.getTime() && t < end.getTime()
}

function segmentsForEntries(
  entries: TimeEntry[],
  byItem: Map<string, EntryLoc>,
  byTema: Map<string, EntryLoc>,
): { ms: number; segments: AccountSeg[] } {
  const now = Date.now()
  const byAccount = new Map<string, AccountSeg>()
  let ms = 0
  for (const entry of entries) {
    const loc = resolveEntryLoc(entry, byItem, byTema)
    if (!loc) continue
    const dur = timeEntryMs(entry, now)
    if (dur <= 0) continue
    ms += dur
    const prev = byAccount.get(loc.accountId)
    if (prev) prev.ms += dur
    else {
      byAccount.set(loc.accountId, {
        accountId: loc.accountId,
        color: loc.accountColor,
        name: loc.accountName,
        ms: dur,
      })
    }
  }
  const segments = [...byAccount.values()].sort((a, b) => b.ms - a.ms)
  return { ms, segments }
}

type EntryIndexes = {
  byItem: Map<string, EntryLoc>
  byTema: Map<string, EntryLoc>
}

function buildDayBuckets(
  rangeStart: Date,
  entries: TimeEntry[],
  indexes: EntryIndexes,
): GridBucket[] {
  const buckets: GridBucket[] = []
  for (let h = 0; h < 24; h++) {
    const start = new Date(
      rangeStart.getFullYear(),
      rangeStart.getMonth(),
      rangeStart.getDate(),
      h,
      0,
      0,
      0,
    )
    const end = new Date(start.getTime() + 60 * 60 * 1000)
    const inBucket = entries.filter((e) => entryInBucket(e, start, end))
    const { ms, segments } = segmentsForEntries(
      inBucket,
      indexes.byItem,
      indexes.byTema,
    )
    buckets.push({
      key: `h-${h}`,
      label: `${pad2(h)}:00`,
      start,
      end,
      ms,
      segments,
    })
  }
  return buckets
}

function buildWeekBuckets(
  rangeStart: Date,
  entries: TimeEntry[],
  indexes: EntryIndexes,
): GridBucket[] {
  return WEEKDAYS.map((label, i) => {
    const start = addDays(rangeStart, i)
    const end = addDays(start, 1)
    const inBucket = entries.filter((e) => entryInBucket(e, start, end))
    const { ms, segments } = segmentsForEntries(
      inBucket,
      indexes.byItem,
      indexes.byTema,
    )
    return {
      key: ymd(start),
      label: tr(label),
      sublabel: String(start.getDate()),
      start,
      end,
      ms,
      segments,
    }
  })
}

function buildMonthBuckets(
  rangeStart: Date,
  entries: TimeEntry[],
  indexes: EntryIndexes,
): GridBucket[] {
  const month = rangeStart.getMonth()
  const year = rangeStart.getFullYear()
  const gridStart = startOfWeek(rangeStart)
  const last = new Date(year, month + 1, 0)
  const gridEnd = addDays(startOfWeek(last), 7)
  const buckets: GridBucket[] = []
  for (let d = new Date(gridStart); d < gridEnd; d = addDays(d, 1)) {
    const start = startOfDay(d)
    const end = addDays(start, 1)
    const inBucket = entries.filter((e) => entryInBucket(e, start, end))
    const { ms, segments } = segmentsForEntries(
      inBucket,
      indexes.byItem,
      indexes.byTema,
    )
    buckets.push({
      key: ymd(start),
      label: String(start.getDate()),
      start,
      end,
      ms,
      segments,
      muted: start.getMonth() !== month,
    })
  }
  return buckets
}

function buildYearBuckets(
  rangeStart: Date,
  entries: TimeEntry[],
  indexes: EntryIndexes,
): GridBucket[] {
  const year = rangeStart.getFullYear()
  return Array.from({ length: 12 }, (_, month) => {
    const start = new Date(year, month, 1)
    const end = new Date(year, month + 1, 1)
    const inBucket = entries.filter((e) => entryInBucket(e, start, end))
    const { ms, segments } = segmentsForEntries(
      inBucket,
      indexes.byItem,
      indexes.byTema,
    )
    return {
      key: `${year}-${pad2(month + 1)}`,
      label: monthAbbr(month),
      start,
      end,
      ms,
      segments,
    }
  })
}

function shiftPeriod(period: TimePeriod, anchorYmd: string, delta: number): string {
  const a = parseYmd(anchorYmd)
  if (period === 'day') return ymd(addDays(a, delta))
  if (period === 'week') return ymd(addDays(startOfWeek(a), delta * 7))
  if (period === 'month') {
    return ymd(new Date(a.getFullYear(), a.getMonth() + delta, 1))
  }
  return ymd(new Date(a.getFullYear() + delta, 0, 1))
}

function CellFill({ segments, maxMs }: { segments: AccountSeg[]; maxMs: number }) {
  if (segments.length === 0 || maxMs <= 0) return null
  const total = segments.reduce((n, s) => n + s.ms, 0)
  const intensity = Math.min(1, Math.max(0.22, total / maxMs))
  return (
    <span
      className="time-cell-fill"
      aria-hidden
      style={{ opacity: 0.22 + intensity * 0.38 }}
    >
      {segments.map((seg) => (
        <span
          key={seg.accountId}
          className="time-cell-seg"
          style={{
            flexGrow: seg.ms,
            background: seg.color,
          }}
        />
      ))}
    </span>
  )
}

export function TimelineView({
  tree,
  unassignedProjects = [],
  accountsEnabled = true,
  onOpenProject,
  onOpenItem,
  onOpenTema,
  onBack,
}: Props) {
  const [pref, setPref] = useState<TimeDashPref>(() => loadTimeDashPref())
  const [drill, setDrill] = useState<GridBucket | null>(null)
  const [timerTick, setTimerTick] = useState(0)

  useEffect(() => {
    saveTimeDashPref(pref)
  }, [pref])

  // The timer is driven from the sidebar: reread the entries when it changes.
  useEffect(() => {
    const reload = () => setTimerTick((n) => n + 1)
    window.addEventListener('twice:timer-activity', reload)
    return () => window.removeEventListener('twice:timer-activity', reload)
  }, [])

  const patchPref = (patch: Partial<TimeDashPref>) => {
    setPref((prev) => {
      const next = { ...prev, ...patch }
      if (patch.accountId !== undefined && patch.accountId !== prev.accountId) {
        next.projectId = ''
        next.temaId = ''
      }
      if (patch.projectId !== undefined && patch.projectId !== prev.projectId) {
        next.temaId = ''
      }
      // Period tab only: keep “today” when the old range includes today, so
      // Year → Week does not stick on Jan 1 of that year.
      if (patch.period !== undefined && patch.anchor === undefined) {
        const todayStr = ymd(startOfDay(new Date()))
        const oldBounds = periodBounds(prev.period, prev.anchor)
        const todayMs = parseYmd(todayStr).getTime()
        const keepToday =
          todayMs >= oldBounds.start.getTime() && todayMs < oldBounds.end.getTime()
        next.anchor = normalizeAnchor(
          patch.period,
          keepToday ? todayStr : prev.anchor,
        )
      } else if (patch.period !== undefined || patch.anchor !== undefined) {
        next.anchor = normalizeAnchor(
          patch.period ?? next.period,
          patch.anchor ?? next.anchor,
        )
      }
      return next
    })
    setDrill(null)
  }

  const indexes = useMemo(
    () => buildEntryIndexes(tree, unassignedProjects),
    [tree, unassignedProjects],
  )
  const bounds = useMemo(
    () => periodBounds(pref.period, pref.anchor),
    [pref.period, pref.anchor],
  )

  const rawEntries = useMemo(
    () =>
      listTimeEntriesInRange(toStorageIso(bounds.start), toStorageIso(bounds.end)),
    // timerTick: refresh when the active-timer strip pause/stop changes entries
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bounds, tree, timerTick],
  )

  const entries = useMemo(
    () => filterEntries(rawEntries, indexes.byItem, indexes.byTema, pref),
    [rawEntries, indexes, pref.accountId, pref.projectId, pref.temaId],
  )

  const totalMs = useMemo(() => {
    const now = Date.now()
    return entries.reduce((n, e) => n + timeEntryMs(e, now), 0)
  }, [entries])

  const accounts = useMemo(
    () => [...tree].sort((a, b) => a.name.localeCompare(b.name)),
    [tree],
  )
  const projects = useMemo(() => {
    const list = pref.accountId
      ? tree.find((a) => a.id === pref.accountId)?.projects ?? []
      : [...tree.flatMap((a) => a.projects), ...unassignedProjects]
    return [...list].sort((a, b) => a.name.localeCompare(b.name))
  }, [tree, unassignedProjects, pref.accountId])

  const temi = useMemo(() => {
    if (!pref.projectId) {
      const list = projects.flatMap((p) => p.temi)
      return [...list].sort((a, b) => a.title.localeCompare(b.title))
    }
    const project = projects.find((p) => p.id === pref.projectId)
    return [...(project?.temi ?? [])].sort((a, b) => a.title.localeCompare(b.title))
  }, [projects, pref.projectId])

  const gridBuckets = useMemo(() => {
    if (pref.period === 'day') return buildDayBuckets(bounds.start, entries, indexes)
    if (pref.period === 'week') return buildWeekBuckets(bounds.start, entries, indexes)
    if (pref.period === 'month')
      return buildMonthBuckets(bounds.start, entries, indexes)
    return buildYearBuckets(bounds.start, entries, indexes)
  }, [pref.period, bounds, entries, indexes])

  const maxBucketMs = useMemo(
    () => Math.max(1, ...gridBuckets.map((b) => b.ms)),
    [gridBuckets],
  )

  const byTema = useMemo(
    () => aggregateTema(entries, indexes.byItem, indexes.byTema),
    [entries, indexes],
  )
  const byProject = useMemo(
    () => aggregateProject(entries, indexes.byItem, indexes.byTema),
    [entries, indexes],
  )
  const byDay = useMemo(() => {
    const days = new Map<string, TimeEntry[]>()
    for (const entry of entries) {
      const day = dayKeyLocal(entry.started_at)
      if (!days.has(day)) days.set(day, [])
      days.get(day)!.push(entry)
    }
    return [...days.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([day, dayEntries]) => ({
        day,
        buckets: aggregateTema(dayEntries, indexes.byItem, indexes.byTema),
      }))
      .filter((d) => d.buckets.length > 0)
  }, [entries, indexes])

  const drillEntries = useMemo(() => {
    if (!drill) return []
    return entries.filter((e) => entryInBucket(e, drill.start, drill.end))
  }, [drill, entries])

  const setQuick = (period: TimePeriod, anchor: string) => {
    patchPref({ period, anchor: normalizeAnchor(period, anchor) })
  }

  const today = startOfDay(new Date())
  const thisWeek = startOfWeek(today)
  const thisMonth = startOfMonth(today)
  const thisYear = startOfYear(today)
  const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1)
  const lastYear = new Date(today.getFullYear() - 1, 0, 1)

  const empty = (
    <p className="empty-hint">{tr('No tracked time in this range. Start a timer on an Item or Topic, or widen the filters.')}</p>
  )

  const heading = formatPeriodHeading(pref.period, bounds.start, bounds.end)

  return (
    <div className="pane timeline-pane time-pane">
      <header className="pane-header">
        <div>
          <button type="button" className="linkish" onClick={onBack}>{tr('← Home')}</button>
          <h1>{tr('Time')}</h1>
        </div>
        <div
          className="timeline-mode-bar time-view-toggle"
          role="tablist"
          aria-label={tr('Time view')}
        >
          {(
            [
              { id: 'grid' as TimeViewMode, label: tr('Grid') },
              { id: 'list' as TimeViewMode, label: tr('List') },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={pref.view === m.id}
              className={
                pref.view === m.id ? 'timeline-mode-btn active' : 'timeline-mode-btn'
              }
              onClick={() => patchPref({ view: m.id })}
            >
              {tr(m.label)}
            </button>
          ))}
        </div>
      </header>

      <div className="time-filters">
        {accountsEnabled ? (
          <label className="time-filter">
            <span className="muted small">{tr('Account')}</span>
            <select
              value={pref.accountId}
              onChange={(e) => patchPref({ accountId: e.target.value })}
            >
              <option value="">{tr('All')}</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="time-filter">
          <span className="muted small">{tr('Project')}</span>
          <select
            value={pref.projectId}
            onChange={(e) => patchPref({ projectId: e.target.value })}
          >
            <option value="">{tr('All')}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="time-filter">
          <span className="muted small">{tr('Topic')}</span>
          <select
            value={pref.temaId}
            onChange={(e) => patchPref({ temaId: e.target.value })}
          >
            <option value="">{tr('All')}</option>
            {pref.projectId ? (
              <option value="__loose__">{tr('Quick Items')}</option>
            ) : null}
            {temi.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="time-period-row">
        <div
          className="timeline-mode-bar"
          role="tablist"
          aria-label={tr('Period')}
        >
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={pref.period === p.id}
              className={
                pref.period === p.id
                  ? 'timeline-mode-btn active'
                  : 'timeline-mode-btn'
              }
              onClick={() => patchPref({ period: p.id })}
            >
              {tr(p.label)}
            </button>
          ))}
        </div>
        <div className="time-period-nav">
          <button
            type="button"
            className="ghost time-nav-btn"
            aria-label={tr('Previous')}
            onClick={() => patchPref({ anchor: shiftPeriod(pref.period, pref.anchor, -1) })}
          >
            ‹
          </button>
          <strong className="time-period-label">{heading}</strong>
          <button
            type="button"
            className="ghost time-nav-btn"
            aria-label={tr('Next')}
            onClick={() => patchPref({ anchor: shiftPeriod(pref.period, pref.anchor, 1) })}
          >
            ›
          </button>
        </div>
      </div>

      <div className="time-quick-picks" aria-label={tr('Quick period picks')}>
        <button type="button" className="ghost small" onClick={() => setQuick('day', ymd(today))}>{tr('Today')}</button>
        <button type="button" className="ghost small" onClick={() => setQuick('week', ymd(thisWeek))}>{tr('This week')}</button>
        <button
          type="button"
          className="ghost small"
          onClick={() => setQuick('month', ymd(thisMonth))}
        >{tr('This month')}</button>
        <button type="button" className="ghost small" onClick={() => setQuick('year', ymd(thisYear))}>{tr('This year')}</button>
        <button
          type="button"
          className="ghost small"
          onClick={() => setQuick('month', ymd(lastMonth))}
        >{tr('Last month')}</button>
        <button type="button" className="ghost small" onClick={() => setQuick('year', ymd(lastYear))}>{tr('Last year')}</button>
        {pref.period === 'day' && (
          <label className="time-specific">
            <span className="muted small">{tr('Day')}</span>
            <input
              type="date"
              value={pref.anchor}
              onChange={(e) => {
                if (e.target.value) patchPref({ anchor: e.target.value })
              }}
            />
          </label>
        )}
        {pref.period === 'week' && (
          <label className="time-specific">
            <span className="muted small">{tr('Week of')}</span>
            <input
              type="date"
              value={pref.anchor}
              onChange={(e) => {
                if (e.target.value) patchPref({ anchor: e.target.value })
              }}
            />
          </label>
        )}
        {pref.period === 'month' && (
          <label className="time-specific">
            <span className="muted small">{tr('Month')}</span>
            <input
              type="month"
              value={pref.anchor.slice(0, 7)}
              onChange={(e) => {
                if (e.target.value) patchPref({ anchor: `${e.target.value}-01` })
              }}
            />
          </label>
        )}
        {pref.period === 'year' && (
          <label className="time-specific">
            <span className="muted small">{tr('Year')}</span>
            <input
              type="number"
              min={2000}
              max={2100}
              value={parseYmd(pref.anchor).getFullYear()}
              onChange={(e) => {
                const y = Number(e.target.value)
                if (Number.isFinite(y) && y >= 2000 && y <= 2100) {
                  patchPref({ anchor: `${y}-01-01` })
                }
              }}
            />
          </label>
        )}
      </div>

      <div className="time-total" aria-live="polite">
        <strong>{formatTrackedDuration(totalMs)}</strong>
        <span className="muted small">{tr('in range')}</span>
      </div>

      {pref.view === 'grid' && (
        <section className="time-grid-section" aria-label={tr('Time grid')}>
          {pref.period === 'month' && (
            <div className="time-grid time-grid-month-head" aria-hidden>
              {WEEKDAYS.map((d) => (
                <span key={d} className="time-grid-head">
                  {tr(d)}
                </span>
              ))}
            </div>
          )}
          <div
            className={
              pref.period === 'day'
                ? 'time-grid time-grid-day'
                : pref.period === 'week'
                  ? 'time-grid time-grid-week'
                  : pref.period === 'month'
                    ? 'time-grid time-grid-month'
                    : 'time-grid time-grid-year'
            }
          >
            {gridBuckets.map((bucket) => {
              const active = drill?.key === bucket.key
              return (
                <button
                  key={bucket.key}
                  type="button"
                  className={`time-cell${bucket.muted ? ' muted-cell' : ''}${active ? ' active' : ''}${bucket.ms > 0 ? ' has-time' : ''}`}
                  onClick={() => setDrill(active ? null : bucket)}
                  disabled={bucket.ms <= 0 && !bucket.muted}
                  title={
                    bucket.ms > 0
                      ? `${bucket.label}: ${formatTrackedDuration(bucket.ms)}`
                      : bucket.label
                  }
                >
                  <CellFill segments={bucket.segments} maxMs={maxBucketMs} />
                  <span className="time-cell-label">
                    {bucket.label}
                    {bucket.sublabel ? (
                      <span className="time-cell-sub">{bucket.sublabel}</span>
                    ) : null}
                  </span>
                  {bucket.ms > 0 ? (
                    <span className="time-cell-ms">{formatTrackedDuration(bucket.ms)}</span>
                  ) : (
                    <span className="time-cell-ms empty">&nbsp;</span>
                  )}
                </button>
              )
            })}
          </div>

          {drill && (
            <div className="time-drill">
              <div className="time-drill-head">
                <strong>
                  {drill.label}
                  {drill.sublabel ? ` · ${drill.sublabel}` : ''}
                </strong>
                <span className="muted small">{formatTrackedDuration(drill.ms)}</span>
                <button type="button" className="linkish" onClick={() => setDrill(null)}>{tr('Clear')}</button>
              </div>
              {drillEntries.length === 0 ? (
                <p className="empty-hint">{tr('No entries in this bucket.')}</p>
              ) : (
                <ul className="moc-items flat time-entry-list">
                  {drillEntries.map((entry) => {
                    const loc = resolveEntryLoc(
                      entry,
                      indexes.byItem,
                      indexes.byTema,
                    )
                    if (!loc) return null
                    const ms = timeEntryMs(entry)
                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          onClick={() => {
                            if (loc.open.kind === 'item' && onOpenItem) {
                              onOpenItem(loc.open.id)
                              return
                            }
                            if (loc.open.kind === 'tema' && onOpenTema) {
                              onOpenTema(loc.open.id)
                              return
                            }
                            onOpenProject(loc.projectId)
                          }}
                          style={
                            {
                              ['--account-color']: loc.accountColor,
                            } as CSSProperties
                          }
                        >
                          <span
                            className="time-account-dot"
                            style={{ background: loc.accountColor }}
                            aria-hidden
                          />
                          <span className="muted small">{formatTrackedDuration(ms)}</span>
                          <span className="timeline-bucket">
                            <strong>{loc.title}</strong>
                            <span className="muted small">
                              {loc.accountName} · {loc.projectName} · {loc.temaTitle}
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {pref.view === 'list' && (
        <section className="time-list-section" aria-label={tr('Time list')}>
          <div
            className="timeline-mode-bar"
            role="tablist"
            aria-label={tr('List grouping')}
          >
            {LIST_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={pref.listMode === m.id}
                className={
                  pref.listMode === m.id
                    ? 'timeline-mode-btn active'
                    : 'timeline-mode-btn'
                }
                onClick={() => patchPref({ listMode: m.id })}
              >
                {tr(m.label)}
              </button>
            ))}
          </div>

          {pref.listMode === 'project' &&
            (byProject.length === 0 ? (
              empty
            ) : (
              <ul className="moc-items flat">
                {byProject.map((b) => (
                  <li key={b.projectId}>
                    <button
                      type="button"
                      onClick={() => onOpenProject(b.projectId)}
                      style={
                        {
                          ['--account-color']: b.accountColor,
                        } as CSSProperties
                      }
                    >
                      <span
                        className="time-account-dot"
                        style={{ background: b.accountColor }}
                        aria-hidden
                      />
                      <span className="muted small timeline-meta">
                        <span>{formatDays(b.days)}</span>
                        <span aria-hidden>·</span>
                        <span>{formatTrackedDuration(b.ms)}</span>
                      </span>
                      <span className="timeline-bucket">
                        <strong>{b.projectName}</strong>
                        <span className="muted small">{b.accountName}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}

          {pref.listMode === 'tema' &&
            (byTema.length === 0 ? (
              empty
            ) : (
              <ul className="moc-items flat">
                {byTema.map((b) => (
                  <li key={b.key}>
                    <button
                      type="button"
                      onClick={() => onOpenProject(b.projectId)}
                      style={
                        {
                          ['--account-color']: b.accountColor,
                        } as CSSProperties
                      }
                    >
                      <span
                        className="time-account-dot"
                        style={{ background: b.accountColor }}
                        aria-hidden
                      />
                      <span className="muted small timeline-meta">
                        <span>{formatDays(b.days)}</span>
                        <span aria-hidden>·</span>
                        <span>{formatTrackedDuration(b.ms)}</span>
                      </span>
                      <span className="timeline-bucket">
                        <strong>
                          {b.projectName} · {b.temaTitle}
                        </strong>
                        <span className="muted small">{b.accountName}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}

          {pref.listMode === 'day' &&
            (byDay.length === 0 ? (
              empty
            ) : (
              byDay.map(({ day, buckets }) => (
                <div key={day} className="timeline-day">
                  <h3>{formatDate(day)}</h3>
                  <ul className="moc-items flat">
                    {buckets.map((b) => (
                      <li key={`${day}-${b.key}`}>
                        <button
                          type="button"
                          onClick={() => onOpenProject(b.projectId)}
                          style={
                            {
                              ['--account-color']: b.accountColor,
                            } as CSSProperties
                          }
                        >
                          <span
                            className="time-account-dot"
                            style={{ background: b.accountColor }}
                            aria-hidden
                          />
                          <span className="muted small">
                            {formatTrackedDuration(b.ms)}
                          </span>
                          <span className="timeline-bucket">
                            <strong>
                              {b.projectName} · {b.temaTitle}
                            </strong>
                            <span className="muted small">{b.accountName}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            ))}
        </section>
      )}
    </div>
  )
}
