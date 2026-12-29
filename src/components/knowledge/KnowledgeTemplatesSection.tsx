import { useState } from 'react'
import { useApp } from '../../app/AppContext'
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
import { NotesEditor } from '../notes/NotesEditor'
import { AddButton } from '../common/AddButton'

/** The templates of Knowledge of this vault: saved as they are typed. */
export function KnowledgeTemplatesSection() {
  const { refresh, askDelete } = useApp()
  const [open, setOpen] = useState('')
  const templates = listKnowledgeTemplates()

  const change = (template: KnowledgeTemplate, content: Partial<TemplateContent>) => {
    updateKnowledgeTemplate(template.id, { content: { ...template.content, ...content } })
    refresh()
  }

  return (
    <section className="setting-block knowledge-templates">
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
                  refresh()
                }}
              />
              <DeleteButton
                label={`${tr('Delete')} · ${template.name}`}
                onClick={() =>
                  askDelete({
                    title: tr('Delete the template “{0}”?', template.name),
                    message: tr('The Knowledge of your projects does not change.'),
                    run: () => deleteKnowledgeTemplate(template.id),
                  })
                }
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
                <AddButton
                  onClick={() => change(template, { areas: [...areas, { title: '', body: '' }] })}
                >
                  {tr('Area')}
                </AddButton>
              </div>
            ) : null}
          </div>
        )
      })}
      <AddButton
        onClick={() => {
          setOpen(createKnowledgeTemplate(tr('New template')))
          refresh()
        }}
      >
        {tr('Template')}
      </AddButton>
    </section>
  )
}
