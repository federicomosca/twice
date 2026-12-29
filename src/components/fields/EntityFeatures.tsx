import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { documentsOn, listDocuments, setDocumentsOn } from '../../db/documents'
import { linksOn, listEntityLinks, setLinksOn } from '../../db/links'
import type { DocumentOwnerKind } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'

type Key = 'url' | 'path' | 'documents'

/** The switches of a Topic or an Item: which sections its page shows. */
export function EntityFeatures({ owner }: { owner: { kind: DocumentOwnerKind; id: string } }) {
  const { refresh } = useApp()
  /** A section with saved data, waiting to be turned off. */
  const [hiding, setHiding] = useState<{ key: Key; label: string; count: number } | null>(null)
  const set = (key: Key, value: boolean) => {
    if (key === 'documents') setDocumentsOn(owner.kind, owner.id, value)
    else setLinksOn(owner.kind, owner.id, key, value)
    refresh()
  }
  const options = [
    { key: 'url' as const, label: tr('URLs'), on: linksOn(owner.kind, owner.id, 'url') },
    { key: 'path' as const, label: tr('Local paths'), on: linksOn(owner.kind, owner.id, 'path') },
    { key: 'documents' as const, label: tr('Documents'), on: documentsOn(owner.kind, owner.id) },
  ]

  /** A section with saved data asks before it is hidden. */
  const toggle = (key: Key, value: boolean) => {
    const count = value
      ? 0
      : key === 'documents'
        ? listDocuments(owner).length
        : listEntityLinks(owner.kind, owner.id, key).length
    if (count === 0) {
      set(key, value)
      return
    }
    setHiding({ key, count, label: options.find((o) => o.key === key)!.label })
  }

  return (
    <>
      <div className="feature-buttons" role="group" aria-label={tr('Additional features')}>
        {options.map((o) => (
          <button key={o.key} type="button" aria-pressed={o.on} onClick={() => toggle(o.key, !o.on)}>
            {o.label}
          </button>
        ))}
      </div>

      {hiding ? (
        <ConfirmDialog
          title={tr('Turn off {0}?', hiding.label)}
          message={tr('Turning this off hides saved data ({0}). Nothing is deleted: turn it back on to see it again.', hiding.count)}
          confirmLabel={tr('Turn off')}
          danger={false}
          onCancel={() => setHiding(null)}
          onConfirm={() => {
            set(hiding.key, false)
            setHiding(null)
          }}
        />
      ) : null}
    </>
  )
}
