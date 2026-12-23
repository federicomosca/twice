import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { useI18n } from '../hooks/useI18n'
import { tr } from '../lib/i18n/tr'

export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function useSectionDraft<T>(saved: T): {
  draft: T
  setDraft: Dispatch<SetStateAction<T>>
  dirty: boolean
  save: (persist: (draft: T) => void) => void
  cancel: () => void
} {
  const savedJson = JSON.stringify(saved)
  const [draft, setDraft] = useState(() => cloneJson(saved))
  const dirty = !sameJson(draft, saved)
  const justSaved = useRef(false)

  useEffect(() => {
    if (justSaved.current) {
      setDraft(cloneJson(saved))
      justSaved.current = false
      return
    }
    if (!dirty) setDraft(cloneJson(saved))
    // Intentionally ignore `dirty` as a dep — only follow external `saved`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedJson])

  return {
    draft,
    setDraft,
    dirty,
    save: (persist) => {
      persist(draft)
      justSaved.current = true
    },
    cancel: () => setDraft(cloneJson(saved)),
  }
}

export function SettingsSectionCard({
  title,
  hint,
  dirty,
  busy,
  onSave,
  onCancel,
  showActions = true,
  hideHeading = false,
  children,
}: {
  title: string
  hint?: string
  dirty?: boolean
  busy?: boolean
  onSave?: () => void
  onCancel?: () => void
  showActions?: boolean
  hideHeading?: boolean
  children: ReactNode
}) {
  const { t } = useI18n()
  return (
    <section className="workspaces-settings-card" aria-label={title}>
      {hideHeading ? null : (
        <h3 className="workspaces-settings-sub">{title}</h3>
      )}
      {hint ? <p className="muted small">{hint}</p> : null}
      {children}
      {showActions ? (
        <div className="settings-section-actions">
          <button
            type="button"
            className="ghost"
            disabled={!dirty || busy}
            onClick={onCancel}
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={!dirty || busy}
            onClick={onSave}
          >
            {t('common.save')}
          </button>
        </div>
      ) : null}
    </section>
  )
}

/**
 * One Cancel / Save pair for a whole settings page (sticks to the bottom of
 * the pane). Sections only edit drafts; this applies or discards all of them.
 */
export function SettingsPageActions({
  dirty,
  busy,
  onSave,
  onCancel,
  start,
}: {
  dirty: boolean
  busy?: boolean
  onSave: () => void
  onCancel: () => void
  /** Extra action for the shown section, at the left of the same row. */
  start?: ReactNode
}) {
  const { t } = useI18n()
  return (
    <div className="settings-page-actions">
      {start ? <div className="settings-page-actions-start">{start}</div> : null}
      <button type="button" className="ghost" disabled={!dirty || busy} onClick={onCancel}>
        {t('common.cancel')}
      </button>
      <button type="button" disabled={!dirty || busy} onClick={onSave}>
        {t('common.save')}
      </button>
    </div>
  )
}

export type SettingsSectionDef = {
  id: string
  label: string
  /** Unsaved changes in this section: shown as a dot in the index. */
  dirty?: boolean
  /** Changes apply at once: no Cancel / Save while this section is shown. */
  instant?: boolean
  content: ReactNode
}

/**
 * Index on the left, one section at a time on the right. Drafts live in the
 * parent, so switching section never loses unsaved edits (the index marks them).
 */
export function SettingsSections({
  sections,
  initialId,
  onSectionChange,
}: {
  sections: SettingsSectionDef[]
  initialId?: string
  onSectionChange?: (id: string) => void
}) {
  const [activeId, setActiveId] = useState(initialId ?? sections[0]?.id ?? '')
  const active = sections.find((s) => s.id === activeId) ?? sections[0]
  const shownId = active?.id
  useEffect(() => {
    if (shownId) onSectionChange?.(shownId)
  }, [shownId, onSectionChange])
  if (!active) return null
  return (
    <div className="settings-sections">
      <nav className="settings-sections-nav" aria-label={tr('Sections')}>
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            className={s.id === active.id ? 'on' : ''}
            aria-current={s.id === active.id ? 'page' : undefined}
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
