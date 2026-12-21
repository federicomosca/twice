/** TWICE mark: dots that slow down until one stays still. Uses theme colors. */
const DOTS: Array<[number, number]> = [
  [14, 3.5],
  [26, 4],
  [40, 5],
  [57, 6.5],
  [78, 9],
  [104, 14],
]

export function BrandMark({ className = 'brand-logo' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 46 128 36"
      aria-hidden="true"
      focusable="false"
    >
      {DOTS.map(([cx, r], i) => (
        <circle
          key={cx}
          cx={cx}
          cy={64}
          r={r}
          fill={i < DOTS.length - 1 ? 'var(--accent)' : 'var(--ink)'}
          opacity={i < DOTS.length - 1 ? 0.4 + 0.12 * i : 1}
        />
      ))}
    </svg>
  )
}
