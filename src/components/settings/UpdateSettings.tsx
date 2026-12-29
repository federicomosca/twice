import { useState } from 'react'
import {
  checkForAppUpdate,
  installAppUpdate,
  openReleasesPage,
  type UpdateCheckResult,
} from '../../lib/appUpdater'
import { isDesktopApp } from '../../lib/desktop'
import { tr } from '../../lib/i18n/tr'
import { SettingsChipGroup } from '../SettingsChips'
import type { SectionProps } from './prefsDraft'
import { onOff, SettingBlock } from './SettingBlock'

type Props = SectionProps & {
  version: string
  onCheck: (result: UpdateCheckResult) => void
}

function resultMessage(result: UpdateCheckResult): string | null {
  switch (result.status) {
    case 'up-to-date':
      return tr('Up to date (v{0}).', result.currentVersion)
    case 'available':
      return tr('Update available: v{0} (current v{1}).', result.version, result.currentVersion)
    case 'error':
      return tr('Check failed: {0}. Open Releases manually if needed.', result.message)
    default:
      return null
  }
}

export function UpdateSettings({ draft, patch, version, onCheck }: Props) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [available, setAvailable] = useState(false)
  if (!isDesktopApp()) return null

  const check = async () => {
    setBusy(true)
    setMessage(null)
    const result = await checkForAppUpdate()
    setAvailable(result.status === 'available')
    setMessage(resultMessage(result))
    onCheck(result)
    setBusy(false)
  }

  const install = async () => {
    setBusy(true)
    setMessage(tr('Downloading and installing…'))
    // On success the app relaunches.
    const result = await installAppUpdate()
    if (result.ok) return
    setMessage(tr('Install failed: {0}', result.message))
    setBusy(false)
  }

  return (
    <SettingBlock title={tr('App updates')}>
      <p className="muted small">{tr('App version ')}<code>v{version}</code>
      </p>
      <div className="settings-data-actions">
        <button type="button" disabled={busy} onClick={() => void check()}>
          {busy ? tr('Checking…') : tr('Check for updates')}
        </button>
        {available ? (
          <button type="button" disabled={busy} onClick={() => void install()}>
            {tr('Download & install')}
          </button>
        ) : null}
        <button type="button" className="ghost" onClick={openReleasesPage}>
          {tr('Open Releases…')}
        </button>
      </div>
      {message ? <p className="muted small">{message}</p> : null}
      <p className="muted small" style={{ marginTop: '0.75rem' }}>{tr('Check on startup')}</p>
      <SettingsChipGroup
        label={tr('Check on startup')}
        value={draft.checkOnStartup}
        onChange={(checkOnStartup) => patch({ checkOnStartup })}
        options={onOff()}
      />
    </SettingBlock>
  )
}
