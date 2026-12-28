import { useState } from 'react'
import { listManualTemplates, saveAsTemplate } from '../db/manualTemplates'
import type { ManualField, ManualPage } from '../db/types'
import { tr } from '../lib/i18n/tr'
import { PromptDialog } from './PromptDialog'

type Props = {
  defaultName: string
  fields: ManualField[]
  pages: ManualPage[]
  onSaved: (name: string) => void
  onClose: () => void
}

/** Name the template and pick what goes into it; everything is picked at first. */
export function SaveTemplateDialog({ defaultName, fields, pages, onSaved, onClose }: Props) {
  const [name, setName] = useState(defaultName)
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set())
  const named = fields.filter((f) => f.name.trim())
  const properties = named.filter((f) => !left.has(f.id))
  const areas = pages.filter((p) => !left.has(p.id))
  const replaces = listManualTemplates().some(
    (t) => t.name.toLowerCase() === name.trim().toLowerCase(),
  )
  const ready = Boolean(name.trim()) && properties.length + areas.length > 0

  const save = () => {
    if (!ready) return
    saveAsTemplate(name, {
      properties: properties.map((f) => f.name),
      areas: areas.map((p) => p.title),
    })
    onSaved(name.trim())
  }

  const choices = (title: string, rows: { id: string; label: string }[]) =>
    rows.length === 0 ? null : (
      <fieldset>
        <legend>{title}</legend>
        {rows.map((row) => (
          <label key={row.id}>
            <input
              type="checkbox"
              checked={!left.has(row.id)}
              onChange={() => {
                const next = new Set(left)
                if (!next.delete(row.id)) next.add(row.id)
                setLeft(next)
              }}
            />
            {row.label}
          </label>
        ))}
      </fieldset>
    )

  return (
    <PromptDialog
      title={tr('Save as template')}
      message={replaces ? tr('Replaces the template with this name.') : undefined}
      confirmLabel={tr('Save')}
      canConfirm={ready}
      onConfirm={save}
      onCancel={onClose}
    >
      <input
        autoFocus
        value={name}
        placeholder={tr('Template name')}
        aria-label={tr('Template name')}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) save()
        }}
      />
      <div className="template-choices">
        {choices(tr('Properties'), named.map((f) => ({ id: f.id, label: f.name })))}
        {choices(tr('Areas'), pages.map((p) => ({ id: p.id, label: p.title })))}
      </div>
    </PromptDialog>
  )
}
