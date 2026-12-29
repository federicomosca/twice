import { useState } from 'react'
import { formatTrackedDuration } from '../../lib/duration'
import { tr } from '../../lib/i18n/tr'
import type { Group, Slice } from '../../lib/timeReport'

type Props = {
  slices: Slice[]
  total: number
  onOpen: (group: Group) => void
}

const sliceColor = (index: number) => `var(--slice-${index + 1})`

/** The donut of the tracked time and its legend; “Other” opens in place. */
export function TimeChart({ slices, total, onOpen }: Props) {
  const [otherOpen, setOtherOpen] = useState(false)
  return (
    <div className="time-chart">
      <svg className="time-donut" viewBox="0 0 42 42" role="img" aria-label={tr('Time by share')}>
        {slices.map((s, i) => {
          const offset = slices.slice(0, i).reduce((n, before) => n + before.share, 0)
          return (
            <circle
              key={s.id}
              cx="21"
              cy="21"
              r="15.9155"
              pathLength={100}
              style={{ stroke: sliceColor(i) }}
              strokeDasharray={`${s.share} ${100 - s.share}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 21 21)"
              onClick={() => (s.group ? onOpen(s.group) : setOtherOpen(true))}
            >
              <title>{`${s.name}: ${formatTrackedDuration(s.ms)} (${s.percent}%)`}</title>
            </circle>
          )
        })}
        <text x="21" y="22" textAnchor="middle">
          {formatTrackedDuration(total)}
        </text>
      </svg>

      <ul className="time-legend">
        {slices.map((s, i) => (
          <li key={s.id}>
            <LegendRow
              color={sliceColor(i)}
              name={s.group ? s.name : `${s.name} (${s.rest.length})`}
              ms={s.ms}
              percent={s.percent}
              expanded={s.group ? undefined : otherOpen}
              onClick={() => (s.group ? onOpen(s.group) : setOtherOpen((v) => !v))}
            />
            {!s.group && otherOpen ? (
              <ul className="time-legend time-legend-rest">
                {s.rest.map((g) => (
                  <li key={g.id}>
                    <LegendRow
                      color={sliceColor(i)}
                      name={g.name}
                      ms={g.ms}
                      percent={Math.round((g.ms * 100) / total)}
                      onClick={() => onOpen(g)}
                    />
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

function LegendRow(props: {
  color: string
  name: string
  ms: number
  percent: number
  expanded?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="time-legend-row"
      aria-expanded={props.expanded}
      onClick={props.onClick}
    >
      <span className="time-swatch" style={{ background: props.color }} aria-hidden />
      <span className="time-legend-name one-line">{props.name}</span>
      <span className="time-legend-time">{formatTrackedDuration(props.ms)}</span>
      <span className="time-legend-percent">{props.percent}%</span>
    </button>
  )
}
