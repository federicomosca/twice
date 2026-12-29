/** The frame of a page of Settings: the index of its sections, and Cancel / Save. */
import { useEffect, useState, type ReactNode } from 'react'
import { tr } from '../../lib/i18n/tr'

type Section = {
  id: string
  label: string
  /** Unsaved changes in this section: shown as a dot in the index. */
  dirty?: boolean
  /** Changes apply at once: no Cancel / Save while this section is shown. */
  instant?: boolean
  content: ReactNode
}

type SectionsProps = {
  sections: Section[]
  onSectionChange?: (id: string) => void
}

/**
 * Index on the left, one section at a time on the right. Drafts live in the
 * parent, so switching section never loses unsaved edits (the index marks them).
 */
export function SettingsSections({ sections, onSectionChange }: SectionsProps) {
  const [activeId, setActiveId] = useState(sections[0].id)
  const active = sections.find((s) => s.id === activeId) ?? sections[0]
  useEffect(() => onSectionChange?.(active.id), [active.id, onSectionChange])
  return (
    <div className="settings-sections">
      <nav className="settings-sections-nav" aria-label={tr('Sections')}>
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            className={s === active ? 'on' : ''}
            aria-current={s === active ? 'page' : undefined}
            onClick={() => setActiveId(s.id)}
          >
            <span>{s.label}</span>
            {s.dirty ? (
              <span
                className="settings-sections-dot"
                role="img"
                aria-label={tr('Unsaved changes')}
              />
            ) : null}
          </button>
        ))}
      </nav>
      <div
        className="settings-panel"
        key={active.id}
        data-instant={active.instant || undefined}
      >
        <h2 className="settings-panel-title">{active.label}</h2>
        {active.content}
      </div>
    </div>
  )
}

type ActionsProps = {
  dirty: boolean
  busy?: boolean
  onSave: () => void
  onCancel: () => void
  /** Extra action for the shown section, at the left of the same row. */
  start?: ReactNode
}

/**
 * One Cancel / Save pair for a whole settings page (sticks to the bottom of
 * the pane). Sections only edit drafts; this applies or discards all of them.
 */
export function SettingsPageActions({ dirty, busy, onSave, onCancel, start }: ActionsProps) {
  return (
    <div className="settings-page-actions">
      {start ? <div className="settings-page-actions-start">{start}</div> : null}
      <button type="button" className="ghost" disabled={!dirty || busy} onClick={onCancel}>
        {tr('Cancel')}
      </button>
      <button type="button" disabled={!dirty || busy} onClick={onSave}>
        {tr('Save')}
      </button>
    </div>
  )
}
