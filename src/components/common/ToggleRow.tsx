import { tr } from '../../lib/i18n/tr'
import { SettingsChipGroup } from '../settings/SettingsChips'

/** One label + short caption on the left, On / Off on the right. */
export function ToggleRow({
  label,
  hint,
  value,
  disabled,
  onChange,
}: {
  label: string
  hint?: string
  value: boolean
  disabled?: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <div className="vaults-nav-toggle-row">
      <div className="vaults-nav-toggle-copy">
        <span className="vaults-nav-toggle-label">{label}</span>
        {hint ? (
          <span className="muted small vaults-nav-toggle-hint">{hint}</span>
        ) : null}
      </div>
      <SettingsChipGroup
        label={label}
        value={value}
        disabled={disabled}
        onChange={onChange}
        options={
          [
            { value: true, label: tr('On') },
            { value: false, label: tr('Off') },
          ] as const
        }
      />
    </div>
  )
}
