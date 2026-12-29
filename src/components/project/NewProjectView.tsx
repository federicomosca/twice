import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../app/AppContext'
import { createProject } from '../../db/projects'
import { openOnCreatePref } from '../../lib/appPrefs'
import { tr } from '../../lib/i18n/tr'
import { IconPlus, IconProject } from '../common/KindIcons'
import { PaneBackNav } from '../common/PaneBackNav'

/** A new project: its name and, if any, its account. `accountId` is the one it starts from. */
export function NewProjectView({ accountId: initialAccountId = '' }: { accountId?: string }) {
  const { tree, replace, back, refresh } = useApp()
  const [name, setName] = useState('')
  const [accountId, setAccountId] = useState(initialAccountId)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const cancel = () => back({ kind: 'projects' })
  const create = () => {
    if (!name.trim()) return
    const project = createProject({ account_id: accountId || null, name: name.trim() })
    refresh()
    if (openOnCreatePref.load()) replace({ kind: 'project', id: project.id })
    else cancel()
  }

  return (
    <div className="pane new-project-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('New project')}
            kindIcon={<IconProject className="kind-icon" />}
            fallback={{ kind: 'projects' }}
          />
          <h1>{tr('New project')}</h1>
        </div>
      </header>

      <p className="muted small new-project-lead">
        {tr('Create a project. Account is optional — leave empty for solo work.')}
      </p>

      <form
        className="new-project-form"
        onSubmit={(e) => {
          e.preventDefault()
          create()
        }}
      >
        <label className="summary-field">
          <span>{tr('Account (optional)')}</span>
          <select
            value={accountId}
            aria-label={tr('Account (optional)')}
            onChange={(e) => setAccountId(e.target.value)}
          >
            <option value="">{tr('— None —')}</option>
            {tree.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>

        <label className="summary-field">
          <span>{tr('Project name')}</span>
          <input
            ref={inputRef}
            value={name}
            placeholder={tr('e.g. Customer portal')}
            aria-label={tr('Project name')}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') cancel()
            }}
          />
        </label>

        <div className="new-project-actions">
          <button type="button" className="ghost" onClick={cancel}>
            {tr('Cancel')}
          </button>
          <button
            type="submit"
            className="add-action"
            disabled={!name.trim()}
          >
            <IconPlus className="kind-icon" />
            {tr('Create project')}
          </button>
        </div>
      </form>
    </div>
  )
}
