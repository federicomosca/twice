import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { listKnowledgeFields, listKnowledgePages } from '../../db/knowledge'
import { applyTemplate, listKnowledgeTemplates } from '../../db/knowledgeTemplates'
import { listProjectResources } from '../../db/resources'
import { listTopicsForProject } from '../../db/topics'
import type { Project } from '../../db/types'
import { useAreas } from '../../hooks/useAreas'
import { tr } from '../../lib/i18n/tr'
import { AreaBar } from './AreaBar'
import { IconKnowledge, IconPlus } from '../common/KindIcons'
import { KnowledgeArea } from './KnowledgeArea'
import { KnowledgeExport } from './KnowledgeExport'
import { KnowledgeFields } from './KnowledgeFields'
import { NewAreaDialog } from './NewAreaDialog'
import { PageHelp } from '../common/PageHelp'
import { PaneBackNav } from '../common/PaneBackNav'
import { ResourcesSection } from './ResourcesSection'
import { SaveTemplateDialog } from './SaveTemplateDialog'

type Props = {
  project: Project
  /** The area to show first. */
  pageId?: string
}

/** Knowledge of one project: the sheet, then its areas, and a bar to reach each. */
export function KnowledgeView({ project, pageId }: Props) {
  const { open, replace, refresh, flash } = useApp()
  const [dialog, setDialog] = useState<'area' | 'template' | null>(null)
  const fields = listKnowledgeFields(project.id)
  const pages = listKnowledgePages(project.id)
  const topics = listTopicsForProject(project.id)
  const templates = listKnowledgeTemplates()

  const sections = [
    { id: 'sheet', title: tr('Properties') },
    { id: 'resources', title: tr('Resources') },
    ...pages.map(({ id, title }) => ({ id, title })),
  ]
  const { current, scrolled, area, goTo, goToTop } = useAreas(
    sections.map((s) => s.id),
    pageId,
    (id) => replace({ kind: 'knowledge', id: project.id, pageId: id }),
  )

  const blank = pages.length === 0 && fields.length === 0
  return (
    <div className="pane knowledge-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Knowledge')}
            kindIcon={<IconKnowledge className="kind-icon" />}
            fallback={{ kind: 'project', id: project.id }}
          />
          <div className="page-title">
            <h1>
              <button
                type="button"
                className="knowledge-project"
                onClick={() => open({ kind: 'project', id: project.id })}
              >
                {project.name}
              </button>
            </h1>
            <PageHelp page="knowledge" />
          </div>
        </div>
        {!blank || listProjectResources(project.id).length > 0 ? (
          <div className="pane-actions">
            <button type="button" className="ghost" onClick={() => setDialog('template')}>
              {tr('Save as template')}
            </button>
            <KnowledgeExport project={project} />
          </div>
        ) : null}
      </header>

      {blank && templates.length > 0 ? (
        <select
          className="knowledge-from-template"
          value=""
          aria-label={tr('Start from a template')}
          onChange={(e) => {
            applyTemplate(project.id, e.target.value)
            refresh()
          }}
        >
          <option value="">{tr('Start from a template')}…</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      ) : null}

      <div className="knowledge-areas">
        <AreaBar areas={sections} current={current} onGoTo={goTo} />
        <button
          type="button"
          className="ghost add-action knowledge-new"
          onClick={() => setDialog('area')}
        >
          <IconPlus className="kind-icon" />{tr('New area')}
        </button>
      </div>

      <section className="knowledge-page" ref={area('sheet')}>
        <div className="knowledge-page-head">
          <h2>{tr('Properties')}</h2>
        </div>
        <KnowledgeFields projectId={project.id} fields={fields} />
      </section>

      <section className="knowledge-page" ref={area('resources')}>
        <div className="knowledge-page-head">
          <h2>{tr('Resources')}</h2>
        </div>
        <ResourcesSection project={project} />
      </section>

      {pages.map((page) => (
        <section className="knowledge-page" key={page.id} ref={area(page.id)}>
          <KnowledgeArea
            page={page}
            topics={topics}
            onOpenTopic={(id) => {
              // The Topic opens from its top, not as far down as we are here.
              goToTop('instant')
              open({ kind: 'topic', id })
            }}
          />
        </section>
      ))}

      {pages.length === 0 ? (
        <p className="empty-hint knowledge-empty">
          {tr('No areas yet. Add one for each part of the software, with its features.')}
        </p>
      ) : null}

      {scrolled ? (
        <button
          type="button"
          className="knowledge-top"
          title={tr('Back to top')}
          aria-label={tr('Back to top')}
          onClick={() => goToTop('smooth')}
        >
          ↑
        </button>
      ) : null}

      {dialog === 'area' ? (
        <NewAreaDialog
          projectId={project.id}
          topics={topics}
          onClose={() => setDialog(null)}
          onCreated={(id) => {
            setDialog(null)
            refresh()
            goTo(id)
          }}
        />
      ) : null}
      {dialog === 'template' ? (
        <SaveTemplateDialog
          defaultName={project.name}
          fields={fields}
          pages={pages}
          onClose={() => setDialog(null)}
          onSaved={(name) => {
            setDialog(null)
            flash(tr('Template “{0}” saved', name))
          }}
        />
      ) : null}
    </div>
  )
}
