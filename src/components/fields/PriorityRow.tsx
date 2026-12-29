import type { ItemPriority } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { optionLabel, type PriorityOption } from '../../lib/workspaceEntityConfig'
import { PriorityMark } from '../common/PriorityMark'
import { PropRow } from './PropRow'

type Props = {
  id: string
  className?: string
  options: PriorityOption[]
  value: ItemPriority
  onChange: (priority: ItemPriority) => void
}

export function PriorityRow({ id, className, options, value, onChange }: Props) {
  return (
    <PropRow name={tr('priority')} label={tr('Priority')} className={className}>
      {options.map((p) => (
        <label key={p.value} className="check item-priority-option">
          <input
            type="radio"
            name={`priority-${id}`}
            checked={value === p.value}
            onChange={() => onChange(p.value)}
          />
          <PriorityMark className="priority-mark inline" size={14} level={p.value} />
          {optionLabel(p, String(p.value))}
        </label>
      ))}
    </PropRow>
  )
}
