import { useRef } from 'react'

type Props = {
  label: string
  pickTitle: string
  previousLabel: string
  nextLabel: string
  /** What the browser's picker chooses: a day (`2026-05-31`) or a month (`2026-05`). */
  pick: 'date' | 'month'
  value: string
  onPick: (value: string) => void
  onMove: (delta: -1 | 1) => void
}

/** ‹ period ›; clicking the period opens the browser's date picker. */
export function PeriodNav(props: Props) {
  const picker = useRef<HTMLInputElement>(null)
  return (
    <>
      <button
        type="button"
        className="ghost time-nav-btn"
        aria-label={props.previousLabel}
        onClick={() => props.onMove(-1)}
      >
        ‹
      </button>
      <span className="cal-month-pick">
        <button
          type="button"
          className="ghost time-period-label"
          title={props.pickTitle}
          onClick={() => picker.current?.showPicker()}
        >
          {props.label}
        </button>
        {/* Invisible: it only anchors the native picker under the label. */}
        <input
          ref={picker}
          type={props.pick}
          tabIndex={-1}
          aria-hidden
          value={props.value}
          onChange={(e) => {
            if (e.target.value) props.onPick(e.target.value)
          }}
        />
      </span>
      <button
        type="button"
        className="ghost time-nav-btn"
        aria-label={props.nextLabel}
        onClick={() => props.onMove(1)}
      >
        ›
      </button>
    </>
  )
}
