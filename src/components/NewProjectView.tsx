import { tr } from '../lib/i18n/tr'
import { useEffect, useRef, useState } from 'react'
import type { Account } from '../db/types'
import { IconPlus, IconProject } from './KindIcons'
import { PaneBackNav } from './PaneBackNav'

type Props = {
  accounts: Account[]
  /** Prefill when opened from an Account page. */
  initialAccountId?: string
  onBack: () => void
  backLabel?: string
  onCreate: (input: {
    name: string
    accountId: string | null
  }) => void
}

/**
 * Dedicated create-project page — name, optional Account, Create.
 * No Type / Templates (workspace entity config owns stages/types/statuses).
 */
export function NewProjectView({
  accounts,
  initialAccountId = '',
  onBack,
  backLabel = 'Home',
  onCreate,
}: Props) {
  const [name, setName] = useState('')
  const [accountId, setAccountId] = useState(
    initialAccountId,
  )
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const canSubmit = Boolean(name.trim())

  const submit = () => {
    if (!canSubmit) return
    onCreate({
      name: name.trim(),
      accountId:
        accountId.trim() || null,
    })
  }

  return (
    <div className="pane new-project-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('New project')}
            kindIcon={<IconProject className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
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
          submit()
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
            {accounts.map((a) => (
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
              if (e.key === 'Escape') onBack()
            }}
          />
        </label>

        <div className="new-project-actions">
          <button type="button" className="ghost" onClick={onBack}>
            {tr('Cancel')}
          </button>
          <button
            type="submit"
            className="add-action"
            disabled={!canSubmit}
          >
            <IconPlus className="kind-icon" />
            {tr('Create project')}
          </button>
        </div>
      </form>
    </div>
  )
}
