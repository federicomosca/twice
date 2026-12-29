import { useMemo, useState } from 'react'
import { tr } from '../../lib/i18n/tr'

type Props = {
  id: string
  value: string | null
  tags: string[]
  onChange: (next: string | null) => void
  onRemember: (tag: string) => void
  /** Enter on a typed tag, after it is committed: lets a dialog go on. */
  onEnter?: (tag: string) => void
}

/** Free-text artifact tag: type, Enter to confirm, shown as a chip. */
export function ArtifactTagInput({
  id,
  value,
  tags,
  onChange,
  onRemember,
  onEnter,
}: Props) {
  const committed = value?.trim() || ''
  const [editing, setEditing] = useState(!committed)
  const [draft, setDraft] = useState('')
  const q = draft.trim().toLowerCase()
  const suggestions = useMemo(() => {
    if (!q) return []
    return tags
      .filter((t) => t.toLowerCase().includes(q))
      .slice(0, 12)
  }, [tags, q])

  const commit = (raw: string) => {
    const t = raw.trim()
    setDraft('')
    if (!t) {
      onChange(null)
      setEditing(true)
      return
    }
    onChange(t)
    onRemember(t)
    setEditing(false)
  }

  if (!editing && committed) {
    return (
      <span className="artifact-chip">
        <button
          type="button"
          className="artifact-chip-label one-line"
          aria-label={tr('Artifact {0}', committed)}
          title={tr('Click to edit')}
          onClick={() => {
            setDraft(committed)
            setEditing(true)
          }}
        >
          {committed}
        </button>
        <button
          type="button"
          className="artifact-chip-remove"
          aria-label={tr('Remove artifact tag')}
          title={tr('Remove')}
          onClick={() => {
            onChange(null)
            setDraft('')
            setEditing(true)
          }}
        >
          ×
        </button>
      </span>
    )
  }

  return (
    <div className="artifact-tag-input">
      <input
        id={id}
        type="text"
        value={draft}
        aria-label={tr('Artifact')}
        placeholder={tr('Type a tag…')}
        autoComplete="off"
        autoFocus={Boolean(committed)}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit(draft)
            if (draft.trim()) onEnter?.(draft)
          }
          if (e.key === 'Escape') {
            e.preventDefault()
            setDraft('')
            if (committed) setEditing(false)
          }
        }}
      />
      {suggestions.length > 0 ? (
        <ul className="artifact-tag-suggest" role="listbox">
          {suggestions.map((t) => (
            <li key={t}>
              <button
                type="button"
                role="option"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => commit(t)}
              >
                {t}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
