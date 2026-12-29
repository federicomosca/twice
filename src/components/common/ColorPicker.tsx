import { useEffect, useId, useRef, useState } from 'react'
import { ACCOUNT_COLORS } from '../../db/types'

/** Round swatch opening the shared palette. */
export function ColorPicker({
  value,
  label,
  title,
  onChange,
}: {
  value: string
  label: string
  title: string
  onChange: (color: string) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="progress-color-picker account-color-picker" ref={rootRef}>
      <button
        type="button"
        className="progress-color-swatch-btn"
        title={title}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        style={{ background: value }}
      />
      {open ? (
        <div
          id={menuId}
          className="progress-color-menu"
          role="listbox"
          aria-label={label}
        >
          {ACCOUNT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`progress-color-option ${c === value ? 'on' : ''}`}
              style={{ background: c }}
              aria-label={c}
              aria-selected={c === value}
              onClick={(e) => {
                e.stopPropagation()
                onChange(c)
                setOpen(false)
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}
