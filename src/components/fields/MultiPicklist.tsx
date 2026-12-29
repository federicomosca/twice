import { useEffect, useRef, useState } from 'react'
import { tr } from '../../lib/i18n/tr'

type Props<K extends string> = {
  label: string
  options: readonly { key: K; label: string; on: boolean }[]
  /** Return false to close the list, e.g. when a dialog takes over. */
  onToggle: (key: K, on: boolean) => boolean | void
}

/** Dropdown with a checkbox per option; the button lists the ones turned on. */
export function MultiPicklist<K extends string>({ label, options, onToggle }: Props<K>) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const picked = options.filter((o) => o.on).map((o) => o.label)

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="inline-field multi-picklist" ref={rootRef}>
      <span>{label}</span>
      <button
        type="button"
        className="ghost multi-picklist-value"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {picked.length
          ? picked.map((name) => (
              <span key={name} className="multi-picklist-pick">{name}</span>
            ))
          : tr('— None —')}{' '}
        ▾
      </button>
      {open ? (
        <div className="multi-picklist-menu" role="group" aria-label={label}>
          {options.map((o) => (
            <label key={o.key} className="check">
              <input
                type="checkbox"
                checked={o.on}
                onChange={(e) => {
                  if (onToggle(o.key, e.target.checked) === false) setOpen(false)
                }}
              />
              {o.label}
            </label>
          ))}
        </div>
      ) : null}
    </div>
  )
}
