import { useState } from 'react'
import {
  createManualTemplate,
  deleteManualTemplate,
  listManualTemplates,
  updateManualTemplate,
  type ManualTemplate,
  type TemplateContent,
} from '../db/manualTemplates'
import { tr } from '../lib/i18n/tr'
import { ConfirmDialog } from './ConfirmDialog'
import { IconPlus, IconTrash } from './KindIcons'
import { NotesEditor } from './NotesEditor'

/** The templates of Knowledge of this vault: saved as they are typed. */
export function ManualTemplatesSection() {
  const [, setVersion] = useState(0)
  const [open, setOpen] = useState('')
  const [deleting, setDeleting] = useState<ManualTemplate | null>(null)
  const templates = listManualTemplates()
  const changed = () => setVersion((v) => v + 1)

  const change = (template: ManualTemplate, content: Partial<TemplateContent>) => {
    updateManualTemplate(template.id, { content: { ...template.content, ...content } })
    changed()
  }

  return (
    <section className="workspaces-settings-card manual-templates">
      <p className="muted small">
        {tr('A template gives a new Knowledge its property names and areas. Save one from the Knowledge of a project, or make it here.')}
      </p>
      {templates.map((template) => {
        const { properties, areas } = template.content
        const setArea = (at: number, patch: Partial<TemplateContent['areas'][number]>) =>
          change(template, { areas: areas.map((a, i) => (i === at ? { ...a, ...patch } : a)) })
        return (
          <div className="manual-template" key={template.id}>
            <div className="manual-template-head">
              <button
                type="button"
                className="ghost"
                aria-expanded={open === template.id}
                aria-label={tr('Edit')}
                onClick={() => setOpen(open === template.id ? '' : template.id)}
              >
                {open === template.id ? '▾' : '▸'}
              </button>
              <input
                value={template.name}
                aria-label={tr('Template name')}
                placeholder={tr('Template name')}
                onChange={(e) => {
                  updateManualTemplate(template.id, { name: e.target.value })
                  changed()
                }}
              />
              <button
                type="button"
                className="ghost danger icon-action"
                title={tr('Delete')}
                aria-label={`${tr('Delete')} · ${template.name}`}
                onClick={() => setDeleting(template)}
              >
                <IconTrash className="kind-icon" />
              </button>
            </div>
            {open === template.id ? (
              <div className="manual-template-body">
                <label>
                  <span>{tr('Properties, one per line')}</span>
                  <textarea
                    rows={4}
                    value={properties.join('\n')}
                    onChange={(e) =>
                      change(template, {
                        properties: e.target.value ? e.target.value.split('\n') : [],
                      })
                    }
                  />
                </label>
                {areas.map((area, at) => (
                  // Areas have no id; the count in the key reloads editors after a removal.
                  <div className="manual-template-area" key={`${areas.length}:${at}`}>
                    <div className="manual-template-head">
                      <input
                        value={area.title}
                        aria-label={tr('Area name')}
                        placeholder={tr('Area name')}
                        onChange={(e) => setArea(at, { title: e.target.value })}
                      />
                      <button
                        type="button"
                        className="ghost danger icon-action"
                        title={tr('Delete')}
                        aria-label={`${tr('Delete')} · ${area.title}`}
                        onClick={() => change(template, { areas: areas.filter((_, i) => i !== at) })}
                      >
                        <IconTrash className="kind-icon" />
                      </button>
                    </div>
                    <NotesEditor
                      rows={3}
                      value={area.body}
                      aria-label={tr('Area text')}
                      onChange={(body) => setArea(at, { body })}
                    />
                  </div>
                ))}
                <button
                  type="button"
                  className="ghost add-action"
                  onClick={() => change(template, { areas: [...areas, { title: '', body: '' }] })}
                >
                  <IconPlus className="kind-icon" />{tr('Area')}</button>
              </div>
            ) : null}
          </div>
        )
      })}
      <button
        type="button"
        className="ghost add-action"
        onClick={() => {
          setOpen(createManualTemplate(tr('New template')))
          changed()
        }}
      >
        <IconPlus className="kind-icon" />{tr('Template')}</button>
      {deleting ? (
        <ConfirmDialog
          title={tr('Delete the template “{0}”?', deleting.name)}
          message={tr('The Knowledge of your projects does not change.')}
          confirmLabel={tr('Delete')}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            deleteManualTemplate(deleting.id)
            setDeleting(null)
            changed()
          }}
        />
      ) : null}
    </section>
  )
}
