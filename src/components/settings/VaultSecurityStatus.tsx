import { useVaultSecurity } from '../../hooks/useVaultSecurity'
import { tr } from '../../lib/i18n/tr'
import { SettingBlock } from './SettingBlock'

/** What protects this vault. */
export function VaultSecurityStatus() {
  const { encrypted, onWindowsLock, idleMinutes } = useVaultSecurity()
  const triggers = [
    onWindowsLock ? tr('when Windows locks') : null,
    idleMinutes ? tr('after {0} min of inactivity', idleMinutes) : null,
  ].filter(Boolean)
  return (
    <SettingBlock title={tr('Status')}>
      <ul className="muted small">
        <li>{tr('Encryption:')}{' '}
          {encrypted ? tr('on') : tr('off, the vault can be read without a password')}
        </li>
        <li>{tr('Automatic lock:')}{' '}
          {encrypted && triggers.length ? triggers.join(tr(' and ')) : tr('off')}
        </li>
      </ul>
      <p className="muted small">{tr('Set for the whole app, in Settings under Security.')}</p>
    </SettingBlock>
  )
}
