import { isDesktopApp } from '../db/desktopStore'
import { useVaultSecurity } from '../hooks/useVaultSecurity'
import { IDLE_MINUTES, saveAutoLockPref } from '../lib/autoLockPref'
import { SettingsChipGroup } from './SettingsChips'
import { SettingsSectionCard } from './settingsSection'
import { tr } from '../lib/i18n/tr'

/** When the vault locks by itself. Applied at once, like encryption. */
export function VaultLockSettings() {
  const { encrypted, onWindowsLock, idleMinutes } = useVaultSecurity()
  if (!isDesktopApp()) return null
  return (
    <SettingsSectionCard title={tr('Automatic lock')} showActions={false}>
      {encrypted ? (
        <div className="vault-backup">
          <label className="vault-backup-row">
            <input
              type="checkbox"
              checked={onWindowsLock}
              onChange={(e) =>
                saveAutoLockPref({ onWindowsLock: e.target.checked })
              }
            />
            <span>{tr('Lock when Windows locks')}</span>
          </label>
          <p className="muted small">{tr('Lock after this long without using the PC:')}</p>
          <SettingsChipGroup
            label={tr('Lock after inactivity')}
            value={String(idleMinutes)}
            onChange={(minutes) => saveAutoLockPref({ idleMinutes: Number(minutes) })}
            options={IDLE_MINUTES.map((m) => ({
              value: String(m),
              label: m === 0 ? tr('Never') : tr('{0} min', m),
            }))}
          />
        </div>
      ) : (
        <p className="muted small">{tr('Turn on encryption to lock this vault.')}</p>
      )}
    </SettingsSectionCard>
  )
}
