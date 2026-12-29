import { useEffect, useRef, useState } from 'react'
import type { Account } from '../db/types'
import { useI18n } from '../hooks/useI18n'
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
  const { t } = useI18n()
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
            kind={t('project.new')}
            kindIcon={<IconProject className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <h1>{t('project.new')}</h1>
        </div>
      </header>

      <p className="muted small new-project-lead">
        {t('project.newLead')}
      </p>

      <form
        className="new-project-form"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <label className="summary-field">
          <span>{t('project.accountOptional')}</span>
          <select
            value={accountId}
            aria-label={t('project.accountOptional')}
            onChange={(e) => setAccountId(e.target.value)}
          >
            <option value="">{t('project.accountNone')}</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>

        <label className="summary-field">
          <span>{t('project.name')}</span>
          <input
            ref={inputRef}
            value={name}
            placeholder={t('project.namePlaceholder')}
            aria-label={t('project.name')}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onBack()
            }}
          />
        </label>

        <div className="new-project-actions">
          <button type="button" className="ghost" onClick={onBack}>
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="add-action"
            disabled={!canSubmit}
          >
            <IconPlus className="kind-icon" />
            {t('project.create')}
          </button>
        </div>
      </form>
    </div>
  )
}
