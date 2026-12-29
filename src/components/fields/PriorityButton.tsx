import type { ItemPriority } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { optionLabel, type PriorityOption } from '../../lib/vaultEntityConfig'
import { PriorityMark } from '../common/PriorityMark'

type Props = {
  options: PriorityOption[]
  value: ItemPriority
  onChange: (priority: ItemPriority) => void
}

/** What a click gives: one step up, and from the highest (1) back to the lowest (3). */
const NEXT = { 3: 2, 2: 1, 1: 3 } as const

/** The mark of the priority, by the title: each click changes it. */
export function PriorityButton({ options, value, onChange }: Props) {
  const name = (level: ItemPriority) =>
    optionLabel(options.find((p) => p.value === level), String(level))
  return (
    <button
      type="button"
      className="ghost priority-button"
      title={tr('Priority: {0}. Click for {1}', name(value), name(NEXT[value]))}
      aria-label={tr('Priority: {0}', name(value))}
      onClick={() => onChange(NEXT[value])}
    >
      <PriorityMark size={22} level={value} />
    </button>
  )
}
