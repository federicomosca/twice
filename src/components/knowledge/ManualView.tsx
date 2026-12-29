import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { listManualFields, listManualPages } from '../../db/manual'
import { applyTemplate, listManualTemplates } from '../../db/manualTemplates'
import { listProjectResources } from '../../db/resources'
import { listTemiForProject } from '../../db/topics'
import type { Project } from '../../db/types'
import { useAreas } from '../../hooks/useAreas'
import { tr } from '../../lib/i18n/tr'
import { AreaBar } from './AreaBar'
import { IconManual, IconPlus } from '../common/KindIcons'
import { ManualArea } from './ManualArea'
import { ManualExport } from './ManualExport'
import { ManualFields } from './ManualFields'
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
export function ManualView({ project, pageId }: Props) {
  const { open, replace, refresh, flash } = useApp()
  const [dialog, setDialog] = useState<'area' | 'template' | null>(null)
  const fields = listManualFields(project.id)
  const pages = listManualPages(project.id)
  const temi = listTemiForProject(project.id)
  const templates = listManualTemplates()

  const sections = [
    { id: 'sheet', title: tr('Properties') },
    { id: 'resources', title: tr('Resources') },
    ...pages.map(({ id, title }) => ({ id, title })),
  ]
  const { current, scrolled, area, goTo, goToTop } = useAreas(
    sections.map((s) => s.id),
    pageId,
    (id) => replace({ kind: 'manual', id: project.id, pageId: id }),
  )

  const blank = pages.length === 0 && fields.length === 0
  return (
    <div className="pane manual-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Knowledge')}
            kindIcon={<IconManual className="kind-icon" />}
            fallback={{ kind: 'project', id: project.id }}
          />
          <div className="page-title">
            <h1>
              <button
                type="button"
                className="manual-project"
                onClick={() => open({ kind: 'project', id: project.id })}
              >
                {project.name}
              </button>
            </h1>
            <PageHelp page="manual" />
          </div>
        </div>
        {!blank || listProjectResources(project.id).length > 0 ? (
          <div className="pane-actions">
            <button type="button" className="ghost" onClick={() => setDialog('template')}>
              {tr('Save as template')}
            </button>
            <ManualExport project={project} />
          </div>
        ) : null}
      </header>

      {blank && templates.length > 0 ? (
        <select
          className="manual-from-template"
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

      <div className="manual-areas">
        <AreaBar areas={sections} current={current} onGoTo={goTo} />
        <button
          type="button"
          className="ghost add-action manual-new"
          onClick={() => setDialog('area')}
        >
          <IconPlus className="kind-icon" />{tr('New area')}
        </button>
      </div>

      <section className="manual-page" ref={area('sheet')}>
        <div className="manual-page-head">
          <h2>{tr('Properties')}</h2>
        </div>
        <ManualFields projectId={project.id} fields={fields} />
      </section>

      <section className="manual-page" ref={area('resources')}>
        <div className="manual-page-head">
          <h2>{tr('Resources')}</h2>
        </div>
        <ResourcesSection project={project} />
      </section>

      {pages.map((page) => (
        <section className="manual-page" key={page.id} ref={area(page.id)}>
          <ManualArea
            page={page}
            temi={temi}
            onOpenTema={(id) => {
              // The Topic opens from its top, not as far down as we are here.
              goToTop('instant')
              open({ kind: 'tema', id })
            }}
          />
        </section>
      ))}

      {pages.length === 0 ? (
        <p className="empty-hint manual-empty">
          {tr('No areas yet. Add one for each part of the software, with its features.')}
        </p>
      ) : null}

      {scrolled ? (
        <button
          type="button"
          className="manual-top"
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
          temi={temi}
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
