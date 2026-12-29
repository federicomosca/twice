/**
 * TWICE mark: two arcs around a dot, opening to the top right.
 * Inside the app it has no tile: the colours follow the theme (--mark-from/to),
 * as in brand/wordmark-on-light.svg and wordmark-on-dark.svg.
 */
export function BrandMark({ className = 'brand-logo' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="16 16 96 96"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="twice-arc" x1="22" y1="22" x2="106" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: 'var(--mark-from)' }} />
          <stop offset="1" style={{ stopColor: 'var(--mark-to)' }} />
        </linearGradient>
      </defs>
      {/* Centred on the arcs, so it sits true inside the round button. */}
      <g transform="rotate(-45 64 64)">
        <g fill="none" stroke="url(#twice-arc)" strokeWidth="9" strokeLinecap="round">
          <path d="M93.7 34.3 A42 42 0 1 0 93.7 93.7" />
          <path d="M81 47 A24 24 0 1 0 81 81" />
        </g>
        <circle cx="64" cy="64" r="9" fill="url(#twice-arc)" />
      </g>
    </svg>
  )
}
