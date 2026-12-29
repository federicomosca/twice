import { useState } from 'react'
import { checkForAppUpdate, installAppUpdate, openReleasesPage } from '../../lib/appUpdater'
import { isDesktopApp } from '../../lib/desktop'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import { APP_VERSION } from '../../lib/releases'
import type { SectionProps } from './prefsDraft'
import { ChoiceChips, onOff, SettingBlock } from './SettingBlock'

type Props = SectionProps & {
  onCheck: (newVersion: string | null) => void
}

export function UpdateSettings({ draft, patch, onCheck }: Props) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [available, setAvailable] = useState(false)
  if (!isDesktopApp()) return null

  const check = async () => {
    setBusy(true)
    setMessage(null)
    try {
      const version = await checkForAppUpdate()
      setAvailable(version !== null)
      setMessage(
        version
          ? tr('Update available: v{0} (current v{1}).', version, APP_VERSION)
          : tr('Up to date (v{0}).', APP_VERSION),
      )
      onCheck(version)
    } catch (err) {
      setAvailable(false)
      setMessage(tr('Check failed: {0}. Open Releases manually if needed.', errorDetail(err)))
    }
    setBusy(false)
  }

  const install = async () => {
    setBusy(true)
    setMessage(tr('Downloading and installing…'))
    try {
      // Then the app starts again.
      await installAppUpdate()
    } catch (err) {
      setMessage(tr('Install failed: {0}', errorDetail(err)))
      setBusy(false)
    }
  }

  return (
    <SettingBlock title={tr('App updates')}>
      <p className="muted small">{tr('App version ')}<code>v{APP_VERSION}</code>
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
      <ChoiceChips
        label={tr('Check on startup')}
        value={draft.checkOnStartup}
        onChange={(checkOnStartup) => patch({ checkOnStartup })}
        options={onOff()}
      />
    </SettingBlock>
  )
}
