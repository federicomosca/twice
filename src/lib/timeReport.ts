/** Sums, slices and exports behind the Time page. No database, no screen. */

export type ReportLevel = 'account' | 'project' | 'topic' | 'item'

/** One tracked entry, with the names of everything that contains it. */
export type ReportRow = {
  /** Local calendar day, `YYYY-MM-DD`. */
  day: string
  accountId: string
  accountName: string
  projectId: string
  projectName: string
  /** Empty for Items outside any Topic. */
  topicId: string
  topicTitle: string
  /** Empty when the timer ran on the Topic itself. */
  itemId: string
  itemTitle: string
  ms: number
}

export type Group = { id: string; name: string; ms: number; row: ReportRow }

export type Slice = {
  id: string
  name: string
  ms: number
  /** Share of the total, 0–100, for drawing. */
  share: number
  /** Whole percent; the slices add up to 100. */
  percent: number
  /** A group of its own, or `null` for “Other”. */
  group: Group | null
  /** What “Other” gathers. */
  rest: Group[]
}

export const MAX_SLICES = 7

const NEXT: Record<ReportLevel, ReportLevel | null> = {
  account: 'project',
  project: 'topic',
  topic: 'item',
  item: null,
}

export function nextLevel(level: ReportLevel): ReportLevel | null {
  return NEXT[level]
}

/** Identity of a row at a level. */
function keyAt(row: ReportRow, level: ReportLevel): string {
  if (level === 'account') return row.accountId
  if (level === 'project') return row.projectId
  // Loose Items of different projects are different groups.
  const topic = row.topicId || `loose:${row.projectId}`
  if (level === 'topic') return topic
  return row.itemId || `topic:${topic}`
}

function nameAt(row: ReportRow, level: ReportLevel): string {
  if (level === 'account') return row.accountName
  if (level === 'project') return row.projectName
  if (level === 'topic') return row.topicTitle
  return row.itemTitle || row.topicTitle
}

export type Step = { level: ReportLevel; id: string; name: string }

export function rowsInPath(rows: ReportRow[], path: Step[]): ReportRow[] {
  return rows.filter((row) => path.every((s) => keyAt(row, s.level) === s.id))
}

/** Totals per group, largest first. */
export function groupRows(rows: ReportRow[], level: ReportLevel): Group[] {
  const groups = new Map<string, Group>()
  for (const row of rows) {
    const id = keyAt(row, level)
    const group = groups.get(id)
    if (group) group.ms += row.ms
    else groups.set(id, { id, name: nameAt(row, level), ms: row.ms, row })
  }
  return [...groups.values()]
    .filter((g) => g.ms > 0)
    .sort((a, b) => b.ms - a.ms || a.name.localeCompare(b.name))
}

/** Whole percentages that add up to 100 (largest remainders take the rest). */
function percentages(values: number[], total: number): number[] {
  if (total <= 0) return values.map(() => 0)
  const exact = values.map((v) => (v * 100) / total)
  const out = exact.map(Math.floor)
  const left = 100 - out.reduce((n, v) => n + v, 0)
  exact
    .map((v, i) => ({ i, rest: v - out[i] }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i)
    .slice(0, left)
    .forEach(({ i }) => (out[i] += 1))
  return out
}

/** At most {@link MAX_SLICES}: the smallest groups are gathered in one. */
export function toSlices(groups: Group[], otherName: string): Slice[] {
  const over = groups.length > MAX_SLICES
  const shown = over ? groups.slice(0, MAX_SLICES - 1) : groups
  const rest = over ? groups.slice(MAX_SLICES - 1) : []
  const parts = shown.map((g) => ({
    id: g.id,
    name: g.name,
    ms: g.ms,
    group: g as Group | null,
    rest: [] as Group[],
  }))
  if (rest.length) {
    parts.push({
      id: 'other',
      name: otherName,
      ms: rest.reduce((n, g) => n + g.ms, 0),
      group: null,
      rest,
    })
  }
  const total = parts.reduce((n, p) => n + p.ms, 0)
  const percent = percentages(parts.map((p) => p.ms), total)
  return parts.map((p, i) => ({
    ...p,
    share: total > 0 ? (p.ms * 100) / total : 0,
    percent: percent[i],
  }))
}

/** `h:mm:ss`, which spreadsheets read as a duration and can add up. */
export function clockDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}

function cell(value: string, separator: string): string {
  // A leading = + - @ would be run as a formula by the spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return safe.includes(separator) || /["\n\r]/.test(safe)
    ? `"${safe.replace(/"/g, '""')}"`
    : safe
}

/**
 * One line per day and Item, oldest first. The byte order mark and the
 * separator are what Excel expects for the language.
 */
export function toCsv(rows: ReportRow[], headers: string[], separator: ';' | ','): string {
  const lines = new Map<string, ReportRow>()
  for (const row of rows) {
    const key = `${row.day}|${row.projectId}|${keyAt(row, 'item')}`
    const line = lines.get(key)
    if (line) line.ms += row.ms
    else lines.set(key, { ...row })
  }
  const body = [...lines.values()]
    .sort(
      (a, b) =>
        a.day.localeCompare(b.day) ||
        a.accountName.localeCompare(b.accountName) ||
        a.projectName.localeCompare(b.projectName) ||
        a.itemTitle.localeCompare(b.itemTitle),
    )
    .map((r) => [
      r.day,
      r.accountName,
      r.projectName,
      r.topicTitle,
      r.itemTitle,
      clockDuration(r.ms),
    ])
  return (
    '\uFEFF' +
    [headers, ...body]
      .map((line) => line.map((v) => cell(v, separator)).join(separator))
      .join('\r\n') +
    '\r\n'
  )
}
