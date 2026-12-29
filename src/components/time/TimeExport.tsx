import { useState } from 'react'
import { languagePref } from '../../lib/appPrefs'
import { formatTrackedDuration } from '../../lib/duration'
import { errorDetail } from '../../lib/errors'
import { formatLocalDay } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { saveFile } from '../../lib/saveFile'
import { timePdf } from '../../lib/timePdf'
import { lastDay, type Range } from '../../lib/timePeriod'
import { groupRows, toCsv, type ReportLevel, type ReportRow, type Slice } from '../../lib/timeReport'

/** The slice colours of the light theme, for paper. */
const PDF_COLORS = ['#24674a', '#1d5fc4', '#c2571a', '#7b3f98', '#b4232f', '#0f7f86', '#6b746f']

type Props = {
  range: Range
  label: string
  /** The whole period: what the CSV holds. */
  rows: ReportRow[]
  /** What the chart shows: the rest is copied or printed. */
  shown: ReportRow[]
  slices: Slice[]
  level: ReportLevel
  levelName: string
  /** The groups the user went into, from the outermost. */
  path: string[]
}

/** Copy, CSV and PDF of the Time page. */
export function TimeExport({ range, label, rows, shown, slices, level, levelName, path }: Props) {
  const [notice, setNotice] = useState('')
  const title = `${tr('Time')} · ${label}`
  const totalMs = shown.reduce((n, r) => n + r.ms, 0)
  const total = `${tr('Total')}: ${formatTrackedDuration(totalMs)}`
  // Every group, not gathered in “Other”.
  const groups = groupRows(shown, level).map((g) => ({
    name: g.name,
    time: formatTrackedDuration(g.ms),
    percent: Math.round((g.ms * 100) / totalMs),
  }))

  const copy = async () => {
    const lines = [
      path.length ? `${title} · ${path.join(' › ')}` : title,
      total,
      '',
      ...groups.map((g) => `- ${g.name}: ${g.time} (${g.percent}%)`),
    ]
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setNotice(tr('Copied'))
    } catch {
      setNotice(tr('Could not copy'))
    }
  }

  /** Into Downloads on the desktop, as a browser download otherwise. */
  const save = async (extension: string, content: string) => {
    const days = `${formatLocalDay(range.start)}_${formatLocalDay(lastDay(range))}`
    try {
      const path = await saveFile(`twice-${tr('time')}-${days}.${extension}`, content)
      if (path) setNotice(tr('Saved to {0}', path))
    } catch (err) {
      setNotice(errorDetail(err))
    }
  }

  const exportCsv = () =>
    save(
      'csv',
      toCsv(
        rows,
        [tr('Date'), tr('Account'), tr('Project'), tr('Topic'), tr('Item'), tr('Duration')],
        languagePref.load() === 'it' ? ';' : ',',
      ),
    )

  const exportPdf = () => {
    const color = (i: number) => PDF_COLORS[Math.min(i, slices.length - 1)]
    return save(
      'pdf',
      timePdf({
        title,
        subtitle: `${[tr('All'), ...path].join(' › ')} · ${levelName}`,
        total,
        slices: slices.map((s, i) => ({ share: s.share, color: color(i) })),
        headers: [tr('Name'), tr('Duration'), '%'],
        rows: groups.map((g, i) => ({ ...g, color: color(i) })),
      }),
    )
  }

  return (
    <div className="time-export">
      <button type="button" disabled={!shown.length} onClick={() => void copy()}>
        {tr('Copy report')}
      </button>
      <button type="button" disabled={!rows.length} onClick={() => void exportCsv()}>
        {tr('Export CSV')}
      </button>
      <button type="button" disabled={!shown.length} onClick={() => void exportPdf()}>
        {tr('Export PDF')}
      </button>
      {notice ? (
        <span className="muted small" role="status">
          {notice}
        </span>
      ) : null}
    </div>
  )
}
