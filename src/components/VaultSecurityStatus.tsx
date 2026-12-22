import { useVaultSecurity } from '../hooks/useVaultSecurity'
import { SettingsSectionCard } from './settingsSection'

/** What protects this vault. */
export function VaultSecurityStatus() {
  const { encrypted, onWindowsLock, idleMinutes } = useVaultSecurity()
  const triggers = [
    onWindowsLock ? 'when Windows locks' : null,
    idleMinutes ? `after ${idleMinutes} min of inactivity` : null,
  ].filter(Boolean)
  return (
    <SettingsSectionCard title="Status" showActions={false}>
      <ul className="muted small">
        <li>
          Encryption:{' '}
          {encrypted ? 'on' : 'off, the vault can be read without a password'}
        </li>
        <li>
          Automatic lock:{' '}
          {encrypted && triggers.length ? triggers.join(' and ') : 'off'}
        </li>
      </ul>
    </SettingsSectionCard>
  )
}
