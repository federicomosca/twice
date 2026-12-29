import { useRef, useState, type ReactNode } from 'react'
import { tr } from '../../lib/i18n/tr'
import { optionLabel, type LabeledOption } from '../../lib/vaultEntityConfig'

type Props = {
  name: string
  value: string | null
  options: LabeledOption[]
  onChange: (next: string | null) => void
  iconFor?: (id: string) => ReactNode
  /** Offer the free-text Custom option. A custom value already saved stays visible. */
  allowCustom: boolean
}

/** The options of the vault, plus Custom: a free text saved as the value itself. */
export function CustomOptionRadios({ name, value, options, onChange, iconFor, allowCustom }: Props) {
  const isOption = (id: string) => options.some((option) => option.id === id)
  const custom = value && !isOption(value) ? value : null
  /** Custom is chosen, even before a label is typed. */
  const [picked, setPicked] = useState(custom !== null)
  const [typed, setTyped] = useState(custom ?? '')
  const field = useRef<HTMLInputElement>(null)
  const customOn = picked || custom !== null

  const saveCustom = (text: string) => {
    const label = text.trim()
    if (label && !isOption(label)) onChange(label)
  }

  return (
    <>
      {options.map((option) => (
        <label key={option.id} className="check item-type-option">
          <input
            type="radio"
            name={name}
            checked={!customOn && value === option.id}
            onChange={() => {
              setPicked(false)
              onChange(option.id)
            }}
            // Clicking the selected one clears it. No preventDefault: it would
            // tick the radio again after React has cleared it.
            onClick={() => {
              if (!customOn && value === option.id) onChange(null)
            }}
          />
          {iconFor?.(option.id)}
          {optionLabel(option, option.id)}
        </label>
      ))}
      {allowCustom || custom !== null ? (
        <label className="check item-type-option custom-option">
          <input
            type="radio"
            name={name}
            checked={customOn}
            onChange={() => {
              setPicked(true)
              queueMicrotask(() => field.current?.focus())
              saveCustom(typed)
            }}
            onClick={() => {
              if (!customOn) return
              setPicked(false)
              setTyped('')
              onChange(null)
            }}
          />
          {tr('Custom')}
          <input
            ref={field}
            type="text"
            className="custom-option-input"
            value={customOn ? typed : ''}
            disabled={!customOn}
            aria-label={tr('Custom label')}
            placeholder={tr('Type a label')}
            onChange={(e) => {
              setTyped(e.target.value)
              saveCustom(e.target.value)
            }}
            onClick={(e) => e.stopPropagation()}
          />
        </label>
      ) : null}
    </>
  )
}
