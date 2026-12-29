import { useRef, useState } from 'react'
import type { WorkspaceEntityConfig } from '../../lib/workspaceEntityConfig'
import { isWorkspaceEncrypted } from '../../db/client'
import { getSessionKey } from '../../lib/vaultCrypto'
import type { WorkspaceMeta } from '../../lib/workspaces'
import { IconImport } from '../common/KindIcons'
import { tr } from '../../lib/i18n/tr'
import { errorDetail } from '../../lib/errors'
import { Dialog } from './Dialog'

type Props = {
  busy?: boolean
  vaults: WorkspaceMeta[]
  loadSettings: (id: string, password?: string) => Promise<WorkspaceEntityConfig>
  onCancel: () => void
  onCreate: (name: string, copy: WorkspaceEntityConfig | null) => void
  onImport: (name: string, copy: WorkspaceEntityConfig | null) => void
}

/** New workspace — name, settings to copy, create or import. */
export function CreateWorkspaceDialog({
  busy = false,
  vaults,
  loadSettings,
  onCancel,
  onCreate,
  onImport,
}: Props) {
  const [value, setValue] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [copy, setCopy] = useState<WorkspaceEntityConfig | null>(null)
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
      setPassword('')
    } catch (err) {
      if (wanted.current !== id) return
      setCopyError(errorDetail(err))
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
    if (id && (!isWorkspaceEncrypted(id) || getSessionKey(id))) void read(id)
  }

  const nameOk = Boolean(value.trim())
  // A chosen source must have been read, or its settings would be silently lost.
  const canSubmit = nameOk && !busy && (!sourceId || copy != null)

  return (
    <Dialog
      title={tr('Create new vault')}
      className="create-workspace-dialog"
      onClose={onCancel}
      onSubmit={() => {
        if (canSubmit) onCreate(value.trim(), copy)
      }}
      actions={
        <>
          <button type="button" className="ghost" disabled={busy} onClick={onCancel}>
            {tr('Cancel')}
          </button>
          <button
            type="button"
            className="ghost"
            disabled={!canSubmit}
            title={tr('Import…')}
            onClick={() => {
              if (!canSubmit) return
              onImport(value.trim(), copy)
            }}
          >
            <IconImport className="kind-icon" />
            <span>{tr('Import…')}</span>
          </button>
          <button type="submit" disabled={!canSubmit}>
            {tr('Create')}
          </button>
        </>
      }
    >
      <label>
        <span>{tr('Vault name')}</span>
        <input
          autoFocus
          value={value}
          placeholder={tr('e.g. Personal')}
          disabled={busy}
          onChange={(e) => setValue(e.target.value)}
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
        <p className="muted small">{tr('Copies stages, types, statuses, project sections. No data, people, password or backup folders.')}</p>
      ) : null}
    </Dialog>
  )
}
