import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useApp } from '../../app/AppContext'

type Props = {
  value: string
  onChange: (value: string) => void
  'aria-label': string
  className?: string
  /** Focus and select the text on mount, so typing replaces a placeholder title. */
  selectOnMount?: boolean
}

/**
 * Editable title that wraps long names (plain <input> cannot wrap).
 * Enter commits focus blur rather than inserting a newline.
 */
export function TitleInput({
  value,
  onChange,
  'aria-label': ariaLabel,
  className,
  selectOnMount = false,
}: Props) {
  const { typing } = useApp()
  const ref = useRef<HTMLTextAreaElement>(null)
  // What is typed shows at once; `value` follows when the typing pauses.
  const [shown, setShown] = useState({ text: value, value })
  if (shown.value !== value) setShown({ text: value, value })

  const syncHeight = () => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(el.scrollHeight, 1)}px`
  }

  useEffect(() => {
    syncHeight()
  }, [shown.text])

  const selectOnMountRef = useRef(selectOnMount)
  useEffect(() => {
    if (selectOnMountRef.current) ref.current?.select()
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      e.currentTarget.blur()
    }
  }

  return (
    <textarea
      ref={ref}
      className={['title-input', className].filter(Boolean).join(' ')}
      rows={1}
      value={shown.text}
      aria-label={ariaLabel}
      onChange={(e) => {
        const text = e.target.value
        setShown({ text, value })
        typing(() => onChange(text))
      }}
      onInput={syncHeight}
      onKeyDown={onKeyDown}
      // A name that was not accepted gives way to the one saved.
      onBlur={() => setShown({ text: value, value })}
    />
  )
}
