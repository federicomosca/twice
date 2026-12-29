import { tr } from '../../lib/i18n/tr'
import { optionLabel, type LabeledOption } from '../../lib/vaultEntityConfig'
import { IconPlus, ItemTypeIcon } from '../common/KindIcons'

type Props = {
  value: string | null
  options: LabeledOption[]
  onChange: (type: string | null) => void
}

/** The type of an Item or a Topic: each click gives the next one, and after the last none. */
export function TypeButton({ value, options, onChange }: Props) {
  const at = options.findIndex((option) => option.id === value)
  const next: LabeledOption | undefined = options[at + 1]
  const name = (option?: LabeledOption) => (option ? optionLabel(option, option.id) : tr('none'))
  return (
    <button
      type="button"
      className={`type-button ${value ? '' : 'empty'}`.trim()}
      title={tr('Type: {0}. Click for {1}', name(options[at]), name(next))}
      aria-label={tr('Type: {0}', name(options[at]))}
      onClick={() => onChange(next?.id ?? null)}
    >
      {value ? <ItemTypeIcon type={value} /> : <IconPlus className="kind-icon" />}
      <span className="one-line">{value ? name(options[at]) : tr('type')}</span>
    </button>
  )
}
