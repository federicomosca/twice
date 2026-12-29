import type { ReactNode } from 'react'
import { tr } from '../../lib/i18n/tr'
import { SettingsChipGroup, type ChipOption } from '../SettingsChips'

/** A titled box of Settings. */
export function SettingBlock({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children?: ReactNode
}) {
  return (
    <div className="settings-block workspaces-settings-card">
      <h2>{title}</h2>
      {hint ? <p className="muted small">{hint}</p> : null}
      {children}
    </div>
  )
}

/** A box with one choice, and under it (`children`) what depends on it. */
export function ChoiceBlock<T extends string | boolean>({
  title,
  hint,
  value,
  options,
  onChange,
  children,
}: {
  title: string
  hint?: string
  value: T
  options: readonly ChipOption<T>[]
  onChange: (next: T) => void
  children?: ReactNode
}) {
  return (
    <SettingBlock title={title} hint={hint}>
      <SettingsChipGroup label={title} value={value} options={options} onChange={onChange} />
      {children}
    </SettingBlock>
  )
}

export const onOff = () => [
  { value: true, label: tr('On') },
  { value: false, label: tr('Off') },
]
