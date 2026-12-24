/**
 * TWICE mark: two open arcs around a dot, reading as the “c” of the wordmark.
 * Same drawing as brand/symbol.svg and the app icon, in both themes.
 */
export function BrandMark({ className = 'brand-logo' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 128 128"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="twice-tile" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#17302a" />
          <stop offset="1" stopColor="#0a1512" />
        </linearGradient>
        <linearGradient id="twice-arc" x1="22" y1="22" x2="106" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8fffd0" />
          <stop offset="1" stopColor="#14a06a" />
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="30" fill="url(#twice-tile)" />
      <g transform="translate(6 0)">
        <g fill="none" stroke="url(#twice-arc)" strokeWidth="9" strokeLinecap="round">
          <path d="M93.7 34.3 A42 42 0 1 0 93.7 93.7" />
          <path d="M81 47 A24 24 0 1 0 81 81" />
        </g>
        <circle cx="64" cy="64" r="9" fill="#8fffd0" />
      </g>
    </svg>
  )
}
