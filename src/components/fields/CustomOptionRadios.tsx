import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { LabeledOption } from '../../lib/workspaceEntityConfig'
import { optionLabel } from '../../lib/workspaceEntityConfig'
import { tr } from '../../lib/i18n/tr'

type Props = {
  name: string
  value: string | null
  options: LabeledOption[]
  onChange: (next: string | null) => void
  iconFor?: (id: string) => ReactNode
  /** Offer the free-text Custom option (default true). A stored custom value stays visible. */
  allowCustom?: boolean
}

/** Builtin radios plus Custom (free text stored as the field value). */
export function CustomOptionRadios({
  name,
  value,
  options,
  onChange,
  iconFor,
  allowCustom = true,
}: Props) {
  const ids = options.map((o) => o.id)
  const valueIsCustom = Boolean(value && !ids.includes(value))
  const [pickedCustom, setPickedCustom] = useState(valueIsCustom)
  const [draft, setDraft] = useState(valueIsCustom ? value ?? '' : '')
  const textRef = useRef<HTMLInputElement>(null)
  const textId = useId()
  const customOn = pickedCustom || valueIsCustom

  useEffect(() => {
    const custom = Boolean(value && !ids.includes(value))
    setPickedCustom(custom)
    setDraft(custom ? (value ?? '') : '')
  }, [name])

  useEffect(() => {
    if (valueIsCustom) {
      setPickedCustom(true)
      setDraft(value ?? '')
      return
    }
    if (value && ids.includes(value)) {
      setPickedCustom(false)
    }
  }, [value, valueIsCustom])

  const commitDraft = (raw: string) => {
    const t = raw.trim()
    if (!t || ids.includes(t)) return
    onChange(t)
  }

  return (
    <>
      {options.map((opt) => (
        <label key={opt.id} className="check item-type-option">
          <input
            type="radio"
            name={name}
            checked={!customOn && value === opt.id}
            onChange={() => {
              setPickedCustom(false)
              onChange(opt.id)
            }}
            // Clicking the selected one clears it. No preventDefault: it would
            // tick the radio again after React has cleared it.
            onClick={() => {
              if (!customOn && value === opt.id) onChange(null)
            }}
          />
          {iconFor?.(opt.id)}
          {optionLabel(opt, opt.id)}
        </label>
      ))}
      {allowCustom || valueIsCustom ? (
      <label className="check item-type-option custom-option">
        <input
          type="radio"
          name={name}
          checked={customOn}
          onChange={() => {
            setPickedCustom(true)
            queueMicrotask(() => textRef.current?.focus())
            commitDraft(draft)
          }}
          onClick={() => {
            if (!customOn) return
            setPickedCustom(false)
            setDraft('')
            onChange(null)
          }}
        />{tr('Custom')}<input
          ref={textRef}
          id={textId}
          type="text"
          className="custom-option-input"
          value={customOn ? draft : ''}
          disabled={!customOn}
          aria-label={tr('Custom label')}
          placeholder={tr('Type a label')}
          onChange={(e) => {
            const next = e.target.value
            setDraft(next)
            setPickedCustom(true)
            const t = next.trim()
            if (t && !ids.includes(t)) onChange(t)
          }}
          onClick={(e) => e.stopPropagation()}
        />
      </label>
      ) : null}
    </>
  )
}
