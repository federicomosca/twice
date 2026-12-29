import { useRef } from 'react'
import { deleteDocument, getDocument } from '../db/documents'
import { addEntityLink, deleteEntityLink, updateEntityLink } from '../db/links'
import { getProjectConfig, updateProjectSectionFlags } from '../db/vaultConfig'
import {
  listProjectResources,
  type ProjectResource,
  type ResourceKind,
} from '../db/resources'
import { openExternalUrl, revealInFolder } from '../db/desktopStore'
import type { Project } from '../db/types'
import { importFiles, openDocument } from '../lib/documents'
import { tr } from '../lib/i18n/tr'
import { DuplicateLink } from './DuplicateLink'
import { linkHref } from './EntityLinksSection'
import { IconPlus, IconTrash } from './KindIcons'
import { errorDetail } from '../lib/errors'

type Props = {
  project: Project
  onChanged: () => void
  onFlash: (message: string) => void
  onOpenTema: (temaId: string) => void
  onOpenItem: (itemId: string) => void
}

const KINDS: { kind: ResourceKind; label: () => string; add: () => string }[] = [
  { kind: 'url', label: () => tr('URLs'), add: () => tr('URL') },
  { kind: 'path', label: () => tr('Local paths'), add: () => tr('Path') },
  { kind: 'doc', label: () => tr('Documents'), add: () => tr('Document') },
]

/** Everything the project has to open. What is added here belongs to the project. */
export function ResourcesSection({ project, onChanged, onFlash, onOpenTema, onOpenItem }: Props) {
  const files = useRef<HTMLInputElement>(null)
  const all = listProjectResources(project.id)

  // What is added must also show on the project page.
  const turnOn = (kind: ResourceKind) => {
    const flag = ({ url: 'project_urls', path: 'project_local_paths', doc: 'project_documents' } as const)[kind]
    if (!getProjectConfig(project)[flag]) updateProjectSectionFlags(project.id, { [flag]: true })
  }

  const add = (kind: ResourceKind) => {
    if (kind === 'doc') return files.current?.click()
    turnOn(kind)
    addEntityLink('project', project.id, kind, '')
    onChanged()
  }

  const pickFiles = async (list: FileList | null) => {
    const imported = await importFiles({ kind: 'project', id: project.id }, list, onFlash)
    if (files.current) files.current.value = ''
    if (imported > 0) turnOn('doc')
    onChanged()
  }

  const open = (r: ProjectResource) => {
    const failed = (err: unknown) => onFlash(errorDetail(err))
    if (r.kind === 'url') return void openExternalUrl(linkHref(r.value)).catch(failed)
    if (r.kind === 'path') return void revealInFolder(r.value.trim()).catch(failed)
    const doc = getDocument(r.owner, r.id)
    if (doc) void openDocument(doc, onFlash)
  }

  const remove = (r: ProjectResource) => {
    if (r.kind === 'doc') deleteDocument('project', r.id)
    else deleteEntityLink(r.id)
    onChanged()
  }

  return (
    <div className="manual-resources">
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
                            onChanged()
                          }}
                        />
                        <input
                          value={r.value}
                          placeholder={r.kind === 'url' ? 'https://…' : tr('C:\\Users\\…\\folder')}
                          aria-label={addLabel()}
                          onChange={(e) => {
                            updateEntityLink(r.id, { value: e.target.value })
                            onChanged()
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
                        onClick={() => (r.owner === 'tema' ? onOpenTema : onOpenItem)(r.owner_id)}
                      >
                        {r.owner_title}
                      </button>
                    )}
                    {r.value.trim() ? (
                      <button type="button" className="ghost" onClick={() => open(r)}>{tr('Open')}</button>
                    ) : null}
                    {r.owner === 'project' ? (
                      <button
                        type="button"
                        className="ghost danger icon-action"
                        title={tr('Remove')}
                        aria-label={tr('Remove')}
                        onClick={() => remove(r)}
                      >
                        <IconTrash className="kind-icon" />
                      </button>
                    ) : null}
                  </div>
                  {r.kind === 'doc' ? null : (
                    <DuplicateLink
                      linkId={r.id}
                      onUseThat={() => {
                        deleteEntityLink(r.id)
                        onChanged()
                      }}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )
      })}
      <input ref={files} type="file" multiple hidden onChange={(e) => void pickFiles(e.target.files)} />
    </div>
  )
}
