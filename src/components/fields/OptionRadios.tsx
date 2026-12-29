import { optionLabel, type LabeledOption } from '../../lib/vaultEntityConfig'

type Props = {
  name: string
  value: string | null
  options: LabeledOption[]
  onChange: (next: string | null) => void
}

/** One of the options of the vault, or none: a click on the chosen one clears it. */
export function OptionRadios({ name, value, options, onChange }: Props) {
  return options.map((option) => (
    <label key={option.id} className="check item-type-option">
      <input
        type="radio"
        name={name}
        checked={value === option.id}
        onChange={() => onChange(option.id)}
        // No preventDefault: it would tick the radio again after React has cleared it.
        onClick={() => {
          if (value === option.id) onChange(null)
        }}
      />
      {optionLabel(option, option.id)}
    </label>
  ))
}
