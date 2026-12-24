import { useVaultSecurity } from '../hooks/useVaultSecurity'
import { SettingsSectionCard } from './settingsSection'
import { tr } from '../lib/i18n/tr'

/** What protects this vault. */
export function VaultSecurityStatus() {
  const { encrypted, onWindowsLock, idleMinutes } = useVaultSecurity()
  const triggers = [
    onWindowsLock ? 'when Windows locks' : null,
    idleMinutes ? `after ${idleMinutes} min of inactivity` : null,
  ].filter(Boolean)
  return (
    <SettingsSectionCard title={tr('Status')} showActions={false}>
      <ul className="muted small">
        <li>{tr('Encryption:')}{' '}
          {encrypted ? tr('on') : tr('off, the vault can be read without a password')}
        </li>
        <li>{tr('Automatic lock:')}{' '}
          {encrypted && triggers.length ? triggers.join(' and ') : tr('off')}
        </li>
      </ul>
      <p className="muted small">{tr('Set for the whole app, in Settings under Security.')}</p>
    </SettingsSectionCard>
  )
}
