import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { countInSection, sectionOn, showSection, type Section } from '../../db/sections'
import type { Owner } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'

const SECTIONS: { section: Section; label: string }[] = [
  { section: 'url', label: 'URLs' },
  { section: 'path', label: 'Local paths' },
  { section: 'documents', label: 'Documents' },
]

/** Which sections the page of a project, a Topic or an Item shows. */
export function SectionSwitches({ owner }: { owner: Owner }) {
  const { refresh } = useApp()
  /** A section with saved data, waiting to be turned off. */
  const [hiding, setHiding] = useState<{ section: Section; label: string; count: number } | null>(null)

  const show = (section: Section, on: boolean) => {
    showSection(owner, section, on)
    refresh()
  }

  return (
    <>
      <div className="feature-buttons" role="group" aria-label={tr('Additional features')}>
        {SECTIONS.map(({ section, label }) => {
          const on = sectionOn(owner, section)
          return (
            <button
              key={section}
              type="button"
              aria-pressed={on}
              onClick={() => {
                const count = on ? countInSection(owner, section) : 0
                if (count > 0) setHiding({ section, label, count })
                else show(section, !on)
              }}
            >
              {tr(label)}
            </button>
          )
        })}
      </div>

      {hiding ? (
        <ConfirmDialog
          title={tr('Turn off {0}?', tr(hiding.label))}
          message={tr('Turning this off hides saved data ({0}). Nothing is deleted: turn it back on to see it again.', hiding.count)}
          confirmLabel={tr('Turn off')}
          danger={false}
          onCancel={() => setHiding(null)}
          onConfirm={() => {
            show(hiding.section, false)
            setHiding(null)
          }}
        />
      ) : null}
    </>
  )
}
