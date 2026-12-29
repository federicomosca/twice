import type { ReactNode } from 'react'

type Props = {
  name: string
  /** For screen readers. */
  label: string
  children: ReactNode
}

/** A box with what a Topic or an Item can be: its status, its stage. */
export function StateStrip({ name, label, children }: Props) {
  return (
    <div className="state-strip" role="group" aria-label={label}>
      <span className="prop-key">{name}</span>
      <div className="prop-val">{children}</div>
    </div>
  )
}
