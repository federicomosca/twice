import { ACCOUNT_COLORS } from '../../db/types'
import { PopupMenu } from './PopupMenu'

type Props = {
  value: string
  label: string
  title: string
  onChange: (color: string) => void
}

/** Round swatch opening the shared palette. */
export function ColorPicker({ value, label, title, onChange }: Props) {
  return (
    <PopupMenu
      label={label}
      buttonLabel={label}
      buttonClass="color-swatch"
      buttonStyle={{ background: value }}
      title={title}
      menuClass="color-menu"
    >
      {ACCOUNT_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          role="menuitemradio"
          aria-checked={color === value}
          aria-label={color}
          style={{ background: color }}
          onClick={() => onChange(color)}
        />
      ))}
    </PopupMenu>
  )
}
