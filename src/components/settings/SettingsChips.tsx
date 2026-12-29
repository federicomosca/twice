export type ChipOption<T extends string | boolean> = {
  value: T
  label: string
  title?: string
}

export function SettingsChipGroup<T extends string | boolean>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string
  value: T
  options: readonly ChipOption<T>[]
  onChange: (next: T) => void
  disabled?: boolean
}) {
  return (
    <div className="settings-chips" role="radiogroup" aria-label={label}>
      {options.map((opt) => {
        const on = value === opt.value
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={on}
            title={opt.title ?? opt.label}
            disabled={disabled}
            className={on ? 'settings-chip on' : 'settings-chip'}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}
