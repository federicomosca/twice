import { useApp } from '../../app/AppContext'
import { deleteDocument, getDocument } from '../../db/documents'
import { addEntityLink, deleteEntityLink, updateEntityLink } from '../../db/links'
import { getProjectConfig, updateProjectSectionFlags } from '../../db/vaultConfig'
import {
  listProjectResources,
  type ProjectResource,
  type ResourceKind,
} from '../../db/resources'
import { openExternalUrl, revealInFolder } from '../../db/desktopStore'
import type { Project } from '../../db/types'
import { openDocument } from '../../lib/documents'
import { useImportFiles } from '../fields/useImportFiles'
import { tr } from '../../lib/i18n/tr'
import { pickFiles } from '../../lib/pickFiles'
import { DeleteButton } from '../common/DeleteButton'
import { DuplicateLink } from '../common/DuplicateLink'
import { linkHref } from '../fields/EntityLinksSection'
import { IconPlus } from '../common/KindIcons'
import { errorDetail } from '../../lib/errors'

const KINDS: { kind: ResourceKind; label: () => string; add: () => string }[] = [
  { kind: 'url', label: () => tr('URLs'), add: () => tr('URL') },
  { kind: 'path', label: () => tr('Local paths'), add: () => tr('Path') },
  { kind: 'doc', label: () => tr('Documents'), add: () => tr('Document') },
]

/** Everything the project has to open. What is added here belongs to the project. */
export function ResourcesSection({ project }: { project: Project }) {
  const { open: openPage, refresh, flash } = useApp()
  const all = listProjectResources(project.id)

  // What is added must also show on the project page.
  const turnOn = (kind: ResourceKind) => {
    const flag = ({ url: 'project_urls', path: 'project_local_paths', doc: 'project_documents' } as const)[kind]
    if (!getProjectConfig(project)[flag]) updateProjectSectionFlags(project.id, { [flag]: true })
  }

  const importing = useImportFiles()

  const add = (kind: ResourceKind) => {
    if (kind !== 'doc') {
      turnOn(kind)
      addEntityLink('project', project.id, kind, '')
      return refresh()
    }
    pickFiles(
      async (files) => {
        const imported = await importing.run({ kind: 'project', id: project.id }, files)
        if (imported > 0) turnOn('doc')
        refresh()
      },
      { multiple: true },
    )
  }

  const open = (r: ProjectResource) => {
    const failed = (err: unknown) => flash(errorDetail(err))
    if (r.kind === 'url') return void openExternalUrl(linkHref(r.value)).catch(failed)
    if (r.kind === 'path') return void revealInFolder(r.value.trim()).catch(failed)
    const doc = getDocument(r.owner, r.id)
    if (doc) void openDocument(doc, flash)
  }

  const remove = (r: ProjectResource) => {
    if (r.kind === 'doc') deleteDocument('project', r.id)
    else deleteEntityLink(r.id)
    refresh()
  }

  return (
    <div className="knowledge-resources">
      {KINDS.map(({ kind, label, add: addLabel }) => {
        const rows = all.filter((r) => r.kind === kind)
        return (
          <div className="resource-group" key={kind}>
            <div className="resource-head">
              <h3>{label()}</h3>
              <button type="button" className="ghost add-action" onClick={() => add(kind)}>
                <IconPlus className="kind-icon" />{addLabel()}</button>
            </div>
            {rows.map((r) => {
              // The project's own links are edited here; the rest where they live.
              const editable = r.owner === 'project' && r.kind !== 'doc'
              return (
                <div key={r.id}>
                  <div className="resource-row">
                    {editable ? (
                      <>
                        <input
                          className="resource-title"
                          value={r.title}
                          placeholder={tr('Name')}
                          aria-label={tr('Name')}
                          onChange={(e) => {
                            updateEntityLink(r.id, { title: e.target.value })
                            refresh()
                          }}
                        />
                        <input
                          value={r.value}
                          placeholder={r.kind === 'url' ? 'https://…' : tr('C:\\Users\\…\\folder')}
                          aria-label={addLabel()}
                          onChange={(e) => {
                            updateEntityLink(r.id, { value: e.target.value })
                            refresh()
                          }}
                        />
                      </>
                    ) : (
                      <span className="resource-text">
                        {r.title ? <strong>{r.title}</strong> : null} {r.value}
                      </span>
                    )}
                    {r.owner === 'project' ? null : (
                      <button
                        type="button"
                        className="ghost resource-owner"
                        onClick={() => openPage({ kind: r.owner as 'topic' | 'item', id: r.owner_id })}
                      >
                        {r.owner_title}
                      </button>
                    )}
                    {r.value.trim() ? (
                      <button type="button" className="ghost" onClick={() => open(r)}>{tr('Open')}</button>
                    ) : null}
                    {r.owner === 'project' ? (
                      <DeleteButton title={tr('Remove')} onClick={() => remove(r)} />
                    ) : null}
                  </div>
                  {r.kind === 'doc' ? null : (
                    <DuplicateLink
                      linkId={r.id}
                      onUseThat={() => {
                        deleteEntityLink(r.id)
                        refresh()
                      }}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
