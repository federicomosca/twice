/** TWICE mark: a still dot inside two concentric rings. Uses the theme accent. */
export function BrandMark({ className = 'brand-logo' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 128 128"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" stroke="var(--accent)" strokeWidth={11}>
        <circle cx={64} cy={64} r={57} />
        <circle cx={64} cy={64} r={36} />
      </g>
      <circle cx={64} cy={64} r={17} fill="var(--accent)" />
    </svg>
  )
}
