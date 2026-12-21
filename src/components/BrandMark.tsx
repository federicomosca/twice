/**
 * TWICE mark: a still sphere inside two rings fading outwards.
 * Same colors as the app icon (public/favicon.svg) in both themes.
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
        <radialGradient id="twice-rings" cx="64" cy="64" r="57" gradientUnits="userSpaceOnUse">
          <stop offset="0.3" stopColor="#3a9a70" />
          <stop offset="1" stopColor="#92d0b3" />
        </radialGradient>
        <radialGradient id="twice-ball" cx="0.36" cy="0.32" r="0.72">
          <stop offset="0" stopColor="#b5f5d8" />
          <stop offset="0.35" stopColor="#45ad80" />
          <stop offset="1" stopColor="#22593f" />
        </radialGradient>
      </defs>
      <g fill="none" stroke="url(#twice-rings)" strokeWidth={11}>
        <circle cx={64} cy={64} r={57} />
        <circle cx={64} cy={64} r={36} />
      </g>
      <circle cx={64} cy={64} r={20} fill="url(#twice-ball)" />
    </svg>
  )
}
