import { useEffect, useRef, useState } from 'react'
import type { WorkspaceSettings } from '../db/types'
import type { CopiedSettings } from '../db/vaultSettings'
import { isWorkspaceEncrypted } from '../db/client'
import { getSessionKey } from '../lib/vaultCrypto'
import type { WorkspaceMeta } from '../lib/workspaces'
import { parseWorkspaceEntityConfig } from '../lib/workspaceEntityConfig'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../lib/i18n'
import { IconImport } from './KindIcons'
import { SettingsChipGroup } from './SettingsChips'
import { tr } from '../lib/i18n/tr'

export type NewWorkspaceNavChoices = Pick<
  WorkspaceSettings,
  | 'nav_pipeline'
  | 'nav_time'
  | 'nav_learn'
  | 'nav_accounts'
  | 'nav_calendar'
>

export const DEFAULT_NEW_WORKSPACE_NAV: NewWorkspaceNavChoices = {
  nav_pipeline: false,
  nav_time: false,
  nav_learn: false,
  nav_accounts: false,
  nav_calendar: false,
}

type Props = {
  busy?: boolean
  vaults: WorkspaceMeta[]
  loadSettings: (id: string, password?: string) => Promise<CopiedSettings>
  onCancel: () => void
  onCreate: (
    name: string,
    nav: NewWorkspaceNavChoices,
    copy: CopiedSettings | null,
  ) => void
  onImport: (
    name: string,
    nav: NewWorkspaceNavChoices,
    copy: CopiedSettings | null,
  ) => void
}

/** The toggles as the source vault shows them. */
function navFrom({ settings }: CopiedSettings): NewWorkspaceNavChoices {
  if (parseWorkspaceEntityConfig(settings.entity_config_json).core_only) {
    return { ...DEFAULT_NEW_WORKSPACE_NAV }
  }
  return {
    nav_pipeline: settings.nav_pipeline,
    nav_time: settings.show_time_tracking,
    nav_learn: settings.nav_learn,
    nav_accounts: settings.accounts_enabled,
    nav_calendar: settings.nav_calendar,
  }
}

/** New workspace — name, feature/nav toggles (default off), create or import. */
export function CreateWorkspaceDialog({
  busy = false,
  vaults,
  loadSettings,
  onCancel,
  onCreate,
  onImport,
}: Props) {
  const { t } = useI18n()
  const [value, setValue] = useState('')
  const [nav, setNav] = useState<NewWorkspaceNavChoices>({
    ...DEFAULT_NEW_WORKSPACE_NAV,
  })
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const [sourceId, setSourceId] = useState('')
  const [copy, setCopy] = useState<CopiedSettings | null>(null)
  const [password, setPassword] = useState('')
  const [copyError, setCopyError] = useState('')
  /** The latest choice: an older, slower read must not replace it. */
  const wanted = useRef('')

  const read = async (id: string, secret?: string) => {
    setCopyError('')
    try {
      const next = await loadSettings(id, secret)
      if (wanted.current !== id) return
      setCopy(next)
      setNav(navFrom(next))
      setPassword('')
    } catch (err) {
      if (wanted.current !== id) return
      setCopyError(err instanceof Error ? err.message : String(err))
    }
  }

  const needsPassword =
    Boolean(sourceId) &&
    !copy &&
    isWorkspaceEncrypted(sourceId) &&
    !getSessionKey(sourceId)

  const chooseSource = (id: string) => {
    wanted.current = id
    setSourceId(id)
    setCopy(null)
    setPassword('')
    setCopyError('')
    if (!id) setNav({ ...DEFAULT_NEW_WORKSPACE_NAV })
    else if (!isWorkspaceEncrypted(id) || getSessionKey(id)) void read(id)
  }

  const nameOk = Boolean(value.trim())
  // A chosen source must have been read, or its settings would be silently lost.
  const canSubmit = nameOk && !busy && (!sourceId || copy != null)

  const rows: Array<{
    key: keyof NewWorkspaceNavChoices
    label: string
    hintKey: MessageKey
  }> = [
    {
      key: 'nav_pipeline',
      label: t('workspaces.nav.pipeline'),
      hintKey: 'workspaces.nav.pipelineHint',
    },
    {
      key: 'nav_time',
      label: t('workspaces.nav.time'),
      hintKey: 'workspaces.nav.timeHint',
    },
    {
      key: 'nav_learn',
      label: t('workspaces.nav.learn'),
      hintKey: 'workspaces.nav.learnHint',
    },
    {
      key: 'nav_accounts',
      label: t('workspaces.nav.accounts'),
      hintKey: 'workspaces.nav.accountsHint',
    },
    {
      key: 'nav_calendar',
      label: t('workspaces.nav.calendar'),
      hintKey: 'workspaces.nav.calendarHint',
    },
  ]

  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <form
        className="modal create-workspace-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-workspace-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (!canSubmit) return
          onCreate(value.trim(), nav, copy)
        }}
      >
        <h2 id="create-workspace-title">{t('workspaces.createTitle')}</h2>
        <label>
          <span>{t('workspaces.createName')}</span>
          <input
            ref={inputRef}
            value={value}
            placeholder={t('workspaces.createPlaceholder')}
            disabled={busy}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onCancel()
            }}
          />
        </label>

        <label>
          <span>{tr('Copy settings from')}</span>
          <select
            value={sourceId}
            disabled={busy}
            onChange={(e) => chooseSource(e.target.value)}
          >
            <option value="">{tr('— None —')}</option>
            {vaults.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        {needsPassword ? (
          <div className="create-workspace-unlock">
            <input
              type="password"
              value={password}
              placeholder={tr('Password of that vault')}
              aria-label={tr('Password of the source vault')}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                if (password) void read(sourceId, password)
              }}
            />
            <button
              type="button"
              className="ghost"
              disabled={!password}
              onClick={() => void read(sourceId, password)}
            >{tr('Unlock')}</button>
          </div>
        ) : null}
        {copyError ? (
          <p className="vault-backup-error" role="alert">
            {copyError}
          </p>
        ) : null}
        {sourceId ? (
          <p className="muted small">{tr('Copies features, stages, types, statuses, project sections and auto lock. No data, people, password or backup folders.')}</p>
        ) : null}

        <fieldset className="create-workspace-nav" disabled={busy}>
          <legend>{t('workspaces.navAdditional')}</legend>
          <p className="muted small">{t('workspaces.createNavHint')}</p>
          {rows.map((row) => (
            <div key={row.key} className="workspaces-nav-toggle-row">
              <div className="workspaces-nav-toggle-copy">
                <span className="workspaces-nav-toggle-label">{row.label}</span>
                <span className="muted small workspaces-nav-toggle-hint">
                  {t(row.hintKey)}
                </span>
              </div>
              <SettingsChipGroup
                label={row.label}
                value={nav[row.key]}
                disabled={busy}
                onChange={(on) => setNav((prev) => ({ ...prev, [row.key]: on }))}
                options={
                  [
                    { value: true, label: t('common.on') },
                    { value: false, label: t('common.off') },
                  ] as const
                }
              />
            </div>
          ))}
        </fieldset>

        <div className="modal-actions create-workspace-actions">
          <button type="button" className="ghost" disabled={busy} onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="ghost"
            disabled={!canSubmit}
            title={t('workspaces.createImport')}
            onClick={() => {
              if (!canSubmit) return
              onImport(value.trim(), nav, copy)
            }}
          >
            <IconImport className="kind-icon" />
            <span>{t('workspaces.createImport')}</span>
          </button>
          <button type="submit" disabled={!canSubmit}>
            {t('workspaces.createConfirm')}
          </button>
        </div>
      </form>
    </div>
  )
}
