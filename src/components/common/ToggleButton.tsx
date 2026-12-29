import type { ReactNode } from 'react'

type Props = {
  pressed: boolean
  onChange: (pressed: boolean) => void
  children: ReactNode
  id?: string
}

/** A button with an on/off state (enabled = filled). */
export function ToggleButton({ pressed, onChange, children, id }: Props) {
  return (
    <button
      id={id}
      type="button"
      className={`toggle-btn${pressed ? ' toggle-btn-on' : ''}`}
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
    >
      {children}
    </button>
  )
}
