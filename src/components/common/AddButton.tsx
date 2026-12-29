import type { ComponentProps } from 'react'
import { IconPlus } from './KindIcons'

/** “+ Something”: whatever adds or creates. */
export function AddButton({ className = '', children, ...props }: ComponentProps<'button'>) {
  return (
    <button type="button" className={`add-action ${className}`.trim()} {...props}>
      <IconPlus className="kind-icon" />
      {children}
    </button>
  )
}
