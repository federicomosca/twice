import { useState } from 'react'
import {
  createKnowledgeTemplate,
  deleteKnowledgeTemplate,
  listKnowledgeTemplates,
  updateKnowledgeTemplate,
  type KnowledgeTemplate,
  type TemplateContent,
} from '../../db/knowledgeTemplates'
import { tr } from '../../lib/i18n/tr'
import { DeleteButton } from '../common/DeleteButton'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { IconPlus } from '../common/KindIcons'
import { NotesEditor } from '../notes/NotesEditor'

/** The templates of Knowledge of this vault: saved as they are typed. */
export function KnowledgeTemplatesSection() {
  const [, setVersion] = useState(0)
  const [open, setOpen] = useState('')
  const [deleting, setDeleting] = useState<KnowledgeTemplate | null>(null)
  const templates = listKnowledgeTemplates()
  const changed = () => setVersion((v) => v + 1)

  const change = (template: KnowledgeTemplate, content: Partial<TemplateContent>) => {
    updateKnowledgeTemplate(template.id, { content: { ...template.content, ...content } })
    changed()
  }

  return (
    <section className="vaults-settings-card knowledge-templates">
      <p className="muted small">
        {tr('A template gives a new Knowledge its property names and areas. Save one from the Knowledge of a project, or make it here.')}
      </p>
      {templates.map((template) => {
        const { properties, areas } = template.content
        const setArea = (at: number, patch: Partial<TemplateContent['areas'][number]>) =>
          change(template, { areas: areas.map((a, i) => (i === at ? { ...a, ...patch } : a)) })
        return (
          <div className="knowledge-template" key={template.id}>
            <div className="knowledge-template-head">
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
                  updateKnowledgeTemplate(template.id, { name: e.target.value })
                  changed()
                }}
              />
              <DeleteButton
                label={`${tr('Delete')} · ${template.name}`}
                onClick={() => setDeleting(template)}
              />
            </div>
            {open === template.id ? (
              <div className="knowledge-template-body">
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
                  <div className="knowledge-template-area" key={`${areas.length}:${at}`}>
                    <div className="knowledge-template-head">
                      <input
                        value={area.title}
                        aria-label={tr('Area name')}
                        placeholder={tr('Area name')}
                        onChange={(e) => setArea(at, { title: e.target.value })}
                      />
                      <DeleteButton
                        label={`${tr('Delete')} · ${area.title}`}
                        onClick={() => change(template, { areas: areas.filter((_, i) => i !== at) })}
                      />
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
          setOpen(createKnowledgeTemplate(tr('New template')))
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
            deleteKnowledgeTemplate(deleting.id)
            setDeleting(null)
            changed()
          }}
        />
      ) : null}
    </section>
  )
}
