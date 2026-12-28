import { useState, type ReactNode } from 'react'
import {
  documentsOn,
  linksOn,
  listEntityDocuments,
  listEntityLinks,
  setDocumentsOn,
  setLinksOn,
} from '../db/queries'
import type { DocumentOwnerKind } from '../db/types'
import { tr } from '../lib/i18n/tr'
import { ConfirmDialog } from './ConfirmDialog'
import { MultiPicklist } from './MultiPicklist'

type Key = 'url' | 'path' | 'documents'

type Props = {
  ownerKind: DocumentOwnerKind
  ownerId: string
  onChanged?: () => void
  /** Shown at the end of the same row. */
  end?: ReactNode
  /** One on/off button for each section, in place of the picklist. */
  buttons?: boolean
}

/** The switches of a Topic or an Item: which sections its page shows. */
export function EntityFeatures({ ownerKind, ownerId, onChanged, end, buttons }: Props) {
  /** A section with saved data, waiting to be turned off. */
  const [hiding, setHiding] = useState<{ key: Key; label: string; count: number } | null>(null)
  const set = (key: Key, value: boolean) => {
    if (key === 'documents') setDocumentsOn(ownerKind, ownerId, value)
    else setLinksOn(ownerKind, ownerId, key, value)
    onChanged?.()
  }
  const options = [
    { key: 'url' as const, label: tr('URLs'), on: linksOn(ownerKind, ownerId, 'url') },
    { key: 'path' as const, label: tr('Local paths'), on: linksOn(ownerKind, ownerId, 'path') },
    { key: 'documents' as const, label: tr('Documents'), on: documentsOn(ownerKind, ownerId) },
  ]

  /** False when the switch waits for a confirmation. */
  const toggle = (key: Key, value: boolean) => {
    const count = value
      ? 0
      : key === 'documents'
        ? listEntityDocuments(ownerKind, ownerId).length
        : listEntityLinks(ownerKind, ownerId, key).length
    if (count === 0) {
      set(key, value)
      return true
    }
    setHiding({ key, count, label: options.find((o) => o.key === key)!.label })
    return false
  }

  return (
    <>
      <div className="meta-row meta-row-edit">
        {buttons ? (
          <div className="feature-buttons" role="group" aria-label={tr('Additional features')}>
            {options.map((o) => (
              <button key={o.key} type="button" aria-pressed={o.on} onClick={() => toggle(o.key, !o.on)}>
                {o.label}
              </button>
            ))}
          </div>
        ) : (
          <MultiPicklist label={tr('Additional features')} options={options} onToggle={toggle} />
        )}
        {end}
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
