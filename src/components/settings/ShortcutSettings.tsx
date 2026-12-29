import { useState, type KeyboardEvent } from 'react'
import {
  SHORTCUT_ACTIONS,
  comboFromEvent,
  formatCombo,
  reservedReason,
  type ShortcutId,
} from '../../lib/shortcutPref'
import { tr } from '../../lib/i18n/tr'

const GROUPS = [
  { id: 'app', title: 'App' },
  { id: 'editor', title: 'Note editor' },
] as const

type Props = {
  value: Record<ShortcutId, string>
  onChange: (next: Record<ShortcutId, string>) => void
}

/** Click a key, press the new combination. The page's Save applies it. */
export function ShortcutSettings({ value: bound, onChange }: Props) {
  const [recording, setRecording] = useState<ShortcutId | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** A combination pressed for `id` that another action already has. */
  const [conflict, setConflict] = useState<{
    id: ShortcutId
    other: ShortcutId
    combo: string
  } | null>(null)

  const stop = () => {
    setRecording(null)
    setError(null)
  }

  const onKeyDown = (e: KeyboardEvent, id: ShortcutId) => {
    if (recording !== id) return
    if (e.key === 'Tab') return
    // Keep the app's own shortcuts from firing while recording.
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Escape') return stop()
    const combo = comboFromEvent(e.nativeEvent)
    if (!combo) {
      if (!['Alt', 'Control', 'Shift'].includes(e.key)) {
        setError(tr('Use Alt or Ctrl together with a key.'))
      }
      return
    }
    const reserved = reservedReason(combo)
    if (reserved) return setError(reserved)
    const taken = SHORTCUT_ACTIONS.find((a) => a.id !== id && bound[a.id] === combo)
    if (taken) {
      stop()
      return setConflict({ id, other: taken.id, combo })
    }
    onChange({ ...bound, [id]: combo })
    stop()
  }

  return (
    <>
      {GROUPS.map((group) => (
        <div key={group.id} className="settings-block workspaces-settings-card">
          <h2>{tr(group.title)}</h2>
          <ul className="shortcut-rows">
            {SHORTCUT_ACTIONS.filter((a) => a.group === group.id).map((a) => (
              <li key={a.id}>
                <span>{tr(a.label)}</span>
                <button
                  type="button"
                  className={`shortcut-key ${recording === a.id ? 'recording' : ''}`}
                  aria-label={tr('Change the shortcut for {0}', tr(a.label))}
                  onClick={() => {
                    setRecording(a.id)
                    setError(null)
                    setConflict(null)
                  }}
                  onBlur={() => {
                    if (recording === a.id) stop()
                  }}
                  onKeyDown={(e) => onKeyDown(e, a.id)}
                >
                  {recording === a.id
                    ? tr('Press keys… (Esc)')
                    : !bound[a.id]
                      ? tr('None')
                      : formatCombo(bound[a.id])
                        .split('+')
                        .map((part) => (
                          <kbd key={part} className={/^[←→↑↓]$/.test(part) ? 'arrow' : ''}>
                            {part}
                          </kbd>
                        ))}
                </button>
                {recording === a.id && error ? (
                  <span className="shortcut-error small" role="alert">
                    {error}
                  </span>
                ) : null}
                {conflict?.id === a.id ? (
                  <div className="shortcut-conflict small" role="alert">
                    <span>
                      {formatCombo(conflict.combo)}{tr(' is already used by “')}{tr(SHORTCUT_ACTIONS.find((x) => x.id === conflict.other)?.label ?? '')}{tr('”. Swapping gives it ')}{formatCombo(bound[a.id]) || tr('None')}{tr(' instead.')}</span>
                    <button
                      type="button"
                      onClick={() => {
                        onChange({
                          ...bound,
                          [a.id]: conflict.combo,
                          [conflict.other]: bound[a.id],
                        })
                        setConflict(null)
                      }}
                    >{tr('Swap')}</button>
                    <button
                      type="button"
                      onClick={() => setConflict(null)}
                    >{tr('Cancel')}</button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  )
}
