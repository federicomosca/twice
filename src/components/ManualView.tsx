import { useEffect, useRef, useState } from 'react'
import {
  createManualPage,
  deleteManualPage,
  listManualFields,
  createManualField,
  updateManualField,
  deleteManualField,
  linkTopic,
  listPageTopics,
  listManualPages,
  unlinkTopic,
  updateManualPage,
} from '../db/manual'
import type { ManualField, ManualPage, Project } from '../db/types'
import { tr } from '../lib/i18n/tr'
import { applyTemplate, listManualTemplates } from '../db/manualTemplates'
import { exportManualDocument } from '../lib/manualExport'
import { featureOutline } from '../lib/manualOutline'
import { ConfirmDialog } from './ConfirmDialog'
import { IconManual, IconPlus, IconTrash } from './KindIcons'
import { listTemiForProject } from '../db/queries'
import { SaveTemplateDialog } from './SaveTemplateDialog'
import { listProjectResources } from '../db/resources'
import { ResourcesSection } from './ResourcesSection'
import { PromptDialog } from './PromptDialog'
import { NotesEditor } from './NotesEditor'
import { PageHelp } from './PageHelp'
import { PaneBackNav } from './PaneBackNav'
import { TitleInput } from './TitleInput'

type Props = {
  project: Project
  pageId?: string
  onSelectPage: (pageId: string) => void
  onBack: () => void
  backLabel: string
  onChanged: () => void
  onOpenProject: () => void
  onOpenTema: (temaId: string) => void
  onOpenItem: (itemId: string) => void
  /** A passing message; with a path, it offers to open it. */
  onNotify: (message: string, openPath?: string) => void
}

/** The optional field on top of an area: the Topics it comes from. */
function TopicsField({
  topics,
  temi,
  onOpen,
  onLink,
  onUnlink,
}: {
  topics: { id: string; title: string }[]
  temi: { id: string; title: string }[]
  onOpen: (temaId: string) => void
  onLink: (temaId: string) => void
  onUnlink: (temaId: string) => void
}) {
  const free = temi.filter((t) => !topics.some((linked) => linked.id === t.id))
  return (
    <div className="manual-topics">
      <span className="manual-topics-label">
        {tr('Topic')}
      </span>
      {topics.map((t) => (
        <span className="manual-topic" key={t.id}>
          <button type="button" onClick={() => onOpen(t.id)}>{t.title}</button>
          <button
            type="button"
            title={tr('Unlink')}
            aria-label={`${tr('Unlink')} · ${t.title}`}
            onClick={() => onUnlink(t.id)}
          >
            ×
          </button>
        </span>
      ))}
      {free.length > 0 ? (
        <select
          value=""
          aria-label={tr('Topic')}
          onChange={(e) => {
            if (e.target.value) onLink(e.target.value)
          }}
        >
          <option value="">+ {tr('Topic')}</option>
          {free.map((t) => (
            <option key={t.id} value={t.id}>{t.title}</option>
          ))}
        </select>
      ) : null}
    </div>
  )
}

/** Knowledge of one project: the sheet, then its areas, and a bar to reach each. */
export function ManualView({ project, pageId, onSelectPage, onBack, backLabel, onChanged, onOpenProject, onOpenTema, onOpenItem, onNotify }: Props) {
  // The name being typed for a new area; null while not adding one.
  const [adding, setAdding] = useState<string | null>(null)
  const [addingTopic, setAddingTopic] = useState('')
  const strip = useRef<HTMLDivElement>(null)
  const [deleting, setDeleting] = useState<ManualPage | null>(null)
  // Bumped when an outline is written into an area, to reload its editor.
  const [outlined, setOutlined] = useState(0)
  const pages = listManualPages(project.id)
  const [savingTemplate, setSavingTemplate] = useState(false)
  // Left out unless asked: links may be internal or reserved.
  const [withResources, setWithResources] = useState(false)
  const [exporting, setExporting] = useState(false)
  const templates = listManualTemplates()
  const fields = listManualFields(project.id)
  // The field just added, to start typing its name.
  const [newField, setNewField] = useState('')
  const [deletingField, setDeletingField] = useState<ManualField | null>(null)
  const temi = listTemiForProject(project.id)
  const sections = useRef(new Map<string, HTMLElement>())
  // The area to scroll to, once it is on screen.
  const [target, setTarget] = useState(pageId)

  useEffect(() => {
    const el = target ? sections.current.get(target) : undefined
    if (!el) return
    el.scrollIntoView({ block: 'start', behavior: 'smooth' })
    // Restart the highlight even when the same area is asked for twice.
    el.classList.remove('flash')
    void el.offsetWidth
    el.classList.add('flash')
    setTarget(undefined)
  }, [target])

  // The area being read lights its button: the one across the middle of the view.
  const [current, setCurrent] = useState(pageId ?? 'sheet')
  const [scrolled, setScrolled] = useState(false)
  // While a click is still scrolling there, the button clicked stays lit.
  const holdUntil = useRef(0)
  const order = ['sheet', 'resources', ...pages.map((p) => p.id)]
  const orderKey = order.join()

  useEffect(() => {
    const spy = () => {
      const view = sections.current.get('sheet')?.closest('main')
      if (!view) return
      setScrolled(view.scrollTop > 240)
      if (Date.now() < holdUntil.current) return
      const ids = orderKey.split(',')
      const box = view.getBoundingClientRect()
      // At either end the first or last area may never reach the middle.
      if (view.scrollTop <= 4) return setCurrent(ids[0])
      if (view.scrollTop + view.clientHeight >= view.scrollHeight - 4) {
        return setCurrent(ids[ids.length - 1])
      }
      const middle = box.top + box.height / 2
      let best = ids[0]
      for (const id of ids) {
        const el = sections.current.get(id)
        if (el && el.getBoundingClientRect().top <= middle) best = id
      }
      setCurrent(best)
    }
    // Scroll events do not bubble: listen while they go down.
    window.addEventListener('scroll', spy, true)
    return () => window.removeEventListener('scroll', spy, true)
  }, [orderKey])

  // The buttons stay on one line: keep the lit one in sight.
  useEffect(() => {
    const row = strip.current
    const lit = row?.querySelector<HTMLElement>('[aria-current]')
    if (!row || !lit) return
    const box = row.getBoundingClientRect()
    const at = lit.getBoundingClientRect()
    // Not scrollIntoView, which would also move the page.
    if (at.left < box.left) row.scrollLeft -= box.left - at.left + 24
    else if (at.right > box.right) row.scrollLeft += at.right - box.right + 24
  }, [current, orderKey])

  // The wheel over the bar moves along it, when there is more than fits.
  useEffect(() => {
    const row = strip.current
    if (!row) return
    const onWheel = (e: WheelEvent) => {
      if (row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      e.preventDefault()
      row.scrollLeft += e.deltaY
    }
    row.addEventListener('wheel', onWheel, { passive: false })
    return () => row.removeEventListener('wheel', onWheel)
  }, [])

  const goTo = (id: string) => {
    holdUntil.current = Date.now() + 900
    setCurrent(id)
    onSelectPage(id)
    setTarget(id)
  }

  const save = (saved: Promise<string | null>) => {
    saved.then(
      (path) => {
        if (path) onNotify(tr('Saved to {0}', path), path)
      },
      (err: unknown) => onNotify(err instanceof Error ? err.message : String(err)),
    )
  }

  const add = () => {
    if (!adding?.trim()) return
    const created = createManualPage(project.id, adding)
    if (addingTopic) linkTopic(created.id, addingTopic)
    setAdding(null)
    onChanged()
    goTo(created.id)
  }

  return (
    <div className="pane manual-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Knowledge')}
            kindIcon={<IconManual className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <div className="page-title">
            <h1>
              <button type="button" className="manual-project" onClick={onOpenProject}>
                {project.name}
              </button>
            </h1>
            <PageHelp page="manual" />
          </div>
        </div>
        {pages.length > 0 || fields.length > 0 || listProjectResources(project.id).length > 0 ? (
          <div className="pane-actions">
            <button type="button" className="ghost" onClick={() => setSavingTemplate(true)}>
              {tr('Save as template')}
            </button>
            <button
              type="button"
              title={tr('An open document (.odt) to keep editing')}
              onClick={() => {
                // Nothing to ask about without resources.
                if (listProjectResources(project.id).some((r) => r.value.trim())) {
                  setWithResources(false)
                  setExporting(true)
                } else save(exportManualDocument(project))
              }}
            >{tr('Export document')}</button>
          </div>
        ) : null}
      </header>

      {pages.length === 0 && fields.length === 0 && templates.length > 0 ? (
        <select
          className="manual-from-template"
          value=""
          aria-label={tr('Start from a template')}
          onChange={(e) => {
            if (!e.target.value) return
            applyTemplate(project.id, e.target.value)
            setOutlined((n) => n + 1)
            onChanged()
          }}
        >
          <option value="">{tr('Start from a template')}…</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      ) : null}

      <div className="manual-areas">
        <div className="manual-strip" ref={strip}>
          <button
            type="button"
            className="manual-area"
            aria-current={current === 'sheet' || undefined}
            onClick={() => goTo('sheet')}
          >
            {tr('Properties')}
          </button>
          <button
            type="button"
            className="manual-area"
            aria-current={current === 'resources' || undefined}
            onClick={() => goTo('resources')}
          >
            {tr('Resources')}
          </button>
          {pages.map((p) => (
            <button
              key={p.id}
              type="button"
              className="manual-area"
              aria-current={current === p.id || undefined}
              onClick={() => goTo(p.id)}
            >
              {p.title}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="ghost add-action manual-new"
          onClick={() => {
            setAdding('')
            setAddingTopic('')
          }}
        >
          <IconPlus className="kind-icon" />{tr('New area')}
        </button>
      </div>

      <section
        className="manual-page"
        ref={(el) => {
          if (el) sections.current.set('sheet', el)
          else sections.current.delete('sheet')
        }}
      >
        <div className="manual-page-head">
          <h2>{tr('Properties')}</h2>
        </div>
        {fields.length > 0 ? (
          <div className="manual-sheet">
            {fields.map((f) => (
              <div className="manual-field" key={f.id}>
                <input
                  autoFocus={f.id === newField}
                  value={f.name}
                  placeholder={tr('Property name')}
                  aria-label={tr('Property name')}
                  onChange={(e) => {
                    updateManualField(f.id, { name: e.target.value })
                    onChanged()
                  }}
                />
                <textarea
                  // Grows with its text (field-sizing in the stylesheet).
                  rows={1}
                  value={f.value}
                  aria-label={f.name || tr('Value')}
                  placeholder={tr('Value')}
                  onChange={(e) => {
                    updateManualField(f.id, { value: e.target.value })
                    onChanged()
                  }}
                />
                <button
                  type="button"
                  className="ghost danger icon-action"
                  title={tr('Delete')}
                  aria-label={`${tr('Delete')} · ${f.name}`}
                  onClick={() => {
                    if (f.value.trim()) return setDeletingField(f)
                    deleteManualField(f.id)
                    onChanged()
                  }}
                >
                  <IconTrash className="kind-icon" />
                </button>
              </div>
            ))}
          </div>
        ) : null}
        <button
          type="button"
          className="ghost add-action"
          onClick={() => {
            setNewField(createManualField(project.id))
            onChanged()
          }}
        >
          <IconPlus className="kind-icon" />{tr('Property')}</button>
      </section>

      <section
        className="manual-page"
        ref={(el) => {
          if (el) sections.current.set('resources', el)
          else sections.current.delete('resources')
        }}
      >
        <div className="manual-page-head">
          <h2>{tr('Resources')}</h2>
        </div>
        <ResourcesSection
          project={project}
          onChanged={onChanged}
          onFlash={onNotify}
          onOpenTema={onOpenTema}
          onOpenItem={onOpenItem}
        />
      </section>

      {pages.map((page) => (
        <section
          className="manual-page"
          key={page.id}
          ref={(el) => {
            if (el) sections.current.set(page.id, el)
            else sections.current.delete(page.id)
          }}
        >
          <div className="manual-page-head">
            <TitleInput
              value={page.title}
              aria-label={tr('Area name')}
              onChange={(title) => {
                updateManualPage(page.id, { title })
                onChanged()
              }}
            />
            <button
              type="button"
              className="ghost danger icon-action"
              title={tr('Delete')}
              aria-label={tr('Delete')}
              onClick={() => setDeleting(page)}
            >
              <IconTrash className="kind-icon" />
            </button>
          </div>
          <TopicsField
            topics={listPageTopics(page.id)}
            temi={temi}
            onOpen={(temaId) => {
              // The Topic opens from its top, not as far down as we are here.
              sections.current.get('sheet')?.closest('main')?.scrollTo({ top: 0 })
              onOpenTema(temaId)
            }}
            onLink={(temaId) => {
              linkTopic(page.id, temaId)
              onChanged()
            }}
            onUnlink={(temaId) => {
              unlinkTopic(page.id, temaId)
              onChanged()
            }}
          />
          {page.body.trim() ? null : (
            <button
              type="button"
              className="ghost manual-outline"
              onClick={() => {
                updateManualPage(page.id, { body: featureOutline() })
                setOutlined((n) => n + 1)
                onChanged()
              }}
            >{tr('Insert the outline of a feature')}</button>
          )}
          <NotesEditor
            // Remounted when the outline is inserted into an empty page.
            key={`${page.id}:${outlined}`}
            value={page.body}
            // As tall as its text.
            rows={3}
            aria-label={tr('Area text')}
            onChange={(body) => {
              updateManualPage(page.id, { body })
              onChanged()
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
          onClick={() => {
            holdUntil.current = Date.now() + 900
            setCurrent('sheet')
            sections.current.get('sheet')?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' })
          }}
        >
          ↑
        </button>
      ) : null}

      {adding !== null ? (
        <PromptDialog
          title={tr('New area')}
          confirmLabel={tr('Add')}
          canConfirm={Boolean(adding.trim())}
          onConfirm={add}
          onCancel={() => setAdding(null)}
        >
          <input
            autoFocus
            value={adding}
            placeholder={tr('Area name')}
            aria-label={tr('Area name')}
            onChange={(e) => setAdding(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) add()
            }}
          />
          {temi.length > 0 ? (
            <select
              value={addingTopic}
              aria-label={tr('Topic')}
              onChange={(e) => setAddingTopic(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  add()
                }
              }}
            >
              <option value="">{tr('No Topic')}</option>
              {temi.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </select>
          ) : null}
        </PromptDialog>
      ) : null}

      {exporting ? (
        <PromptDialog
          title={tr('Export document')}
          confirmLabel={tr('Export')}
          canConfirm
          onConfirm={() => {
            setExporting(false)
            save(exportManualDocument(project, withResources))
          }}
          onCancel={() => setExporting(false)}
        >
          <label className="manual-with-resources">
            <input
              autoFocus
              type="checkbox"
              checked={withResources}
              onChange={(e) => setWithResources(e.target.checked)}
            />
            {tr('Include resources')}
          </label>
        </PromptDialog>
      ) : null}

      {savingTemplate ? (
        <SaveTemplateDialog
          defaultName={project.name}
          fields={fields}
          pages={pages}
          onClose={() => setSavingTemplate(false)}
          onSaved={(name) => {
            setSavingTemplate(false)
            onNotify(tr('Template “{0}” saved', name))
          }}
        />
      ) : null}

      {deletingField ? (
        <ConfirmDialog
          title={tr('Delete the property “{0}”?', deletingField.name)}
          message={tr('Its text is lost.')}
          confirmLabel={tr('Delete')}
          onCancel={() => setDeletingField(null)}
          onConfirm={() => {
            deleteManualField(deletingField.id)
            setDeletingField(null)
            onChanged()
          }}
        />
      ) : null}

      {deleting ? (
        <ConfirmDialog
          title={tr('Delete the area “{0}”?', deleting.title)}
          message={tr('Its text is removed. The Topics it links stay where they are.')}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            deleteManualPage(deleting.id)
            setDeleting(null)
            onChanged()
          }}
        />
      ) : null}
    </div>
  )
}
