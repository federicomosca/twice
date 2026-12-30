type ChoiceProps = {
  label: string
  value: string
  options: { id: string; title: string }[]
  onChange: (id: string) => void
}

/** A field of a dialog with a few answers. */
export function Choice({ label, value, options, onChange }: ChoiceProps) {
  return (
    <label>
      {label}
      <select value={value} disabled={options.length < 2} onChange={(e) => onChange(e.target.value)}>
        {options.map(({ id, title }) => (
          <option key={id} value={id}>{title}</option>
        ))}
      </select>
    </label>
  )
}
