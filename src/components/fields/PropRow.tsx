import type { ReactNode } from 'react'

type Props = {
  /** As written beside the choices. */
  name: string
  /** For screen readers. */
  label: string
  className?: string
  children: ReactNode
}

/** A property of a Topic or an Item, with the choices for it. */
export function PropRow({ name, label, className = '', children }: Props) {
  return (
    <div className={`prop-row ${className}`.trim()} role="group" aria-label={label}>
      <div className="prop-key">{name}</div>
      <div className="prop-val">{children}</div>
    </div>
  )
}
