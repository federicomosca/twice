import { ACCOUNT_COLORS } from '../../db/types'
import { tr } from '../../lib/i18n/tr'

/** The shared palette, all in sight: for a dialog, where `ColorPicker` would open a second one. */
export function ColorChoice({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <div className="color-choice" role="radiogroup" aria-label={tr('Color')}>
      <span>{tr('Color')}</span>
      {ACCOUNT_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={color === value}
          aria-label={color}
          style={{ background: color }}
          onClick={() => onChange(color)}
        />
      ))}
    </div>
  )
}
