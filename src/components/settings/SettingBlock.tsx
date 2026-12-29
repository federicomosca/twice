/** What the sections of Settings are made of: a titled box, and its choices. */
import type { ComponentType, ReactNode } from 'react'
import { tr } from '../../lib/i18n/tr'

type BlockProps = {
  title: string
  hint?: string
  /** For screen readers only, when the page already says it. */
  hideTitle?: boolean
  children?: ReactNode
}

export function SettingBlock({ title, hint, hideTitle = false, children }: BlockProps) {
  return (
    <section className="setting-block" aria-label={title}>
      {hideTitle ? null : <h3>{title}</h3>}
      {hint ? <p className="muted small">{hint}</p> : null}
      {children}
    </section>
  )
}

type Choice = string | boolean

type ChoiceProps<T extends Choice> = {
  /** Of the whole group, for screen readers. */
  label: string
  value: T
  /** On and Off when missing. */
  options?: readonly {
    value: T
    label: string
    title?: string
    /** Shown in place of the label. */
    Icon?: ComponentType<{ className?: string }>
  }[]
  disabled?: boolean
  onChange: (next: T) => void
}

const onOff = <T extends Choice>() => [
  { value: true as T, label: tr('On') },
  { value: false as T, label: tr('Off') },
]

/** One choice among a few, all in sight. */
export function ChoiceChips<T extends Choice>({ label, value, options, disabled, onChange }: ChoiceProps<T>) {
  const choices: NonNullable<typeof options> = options ?? onOff<T>()
  return (
    <div className="settings-chips" role="radiogroup" aria-label={label}>
      {choices.map(({ value: option, label: name, title = name, Icon }) => (
        <button
          key={String(option)}
          type="button"
          role="radio"
          aria-checked={value === option}
          aria-label={Icon ? name : undefined}
          title={title}
          disabled={disabled}
          className={`chip${Icon ? ' chip-icon' : ''}${value === option ? ' on' : ''}`}
          onClick={() => onChange(option)}
        >
          {Icon ? <Icon className="kind-icon" /> : name}
        </button>
      ))}
    </div>
  )
}

/** A box with one choice, and under it (`children`) what depends on it. */
export function ChoiceBlock<T extends Choice>({
  title,
  hint,
  children,
  ...choice
}: Omit<BlockProps, 'hideTitle'> & Omit<ChoiceProps<T>, 'label'>) {
  return (
    <SettingBlock title={title} hint={hint}>
      <ChoiceChips label={title} {...choice} />
      {children}
    </SettingBlock>
  )
}

type SwitchProps = ChoiceProps<boolean> & { hint: string }

/** A name with its caption, and On / Off on the right. */
export function SwitchRow({ hint, ...choice }: SwitchProps) {
  return (
    <div className="vaults-nav-toggle-row">
      <div className="vaults-nav-toggle-copy">
        <span className="vaults-nav-toggle-label">{choice.label}</span>
        <span className="muted small vaults-nav-toggle-hint">{hint}</span>
      </div>
      <ChoiceChips {...choice} />
    </div>
  )
}
