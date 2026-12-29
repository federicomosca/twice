import { isVaultEncrypted } from '../../vault/password'
import { IDLE_MINUTES } from '../../lib/appPrefs'
import { isDesktopApp } from '../../lib/desktop'
import { tr } from '../../lib/i18n/tr'
import { listVaults } from '../../vault/registry'
import type { SectionProps } from './prefsDraft'
import { ChoiceBlock, onOff, SettingBlock } from './SettingBlock'

export function SecuritySettings({ draft, patch }: SectionProps) {
  const { autoLock } = draft
  return (
    <>
      <SettingBlock title={tr('Status')}>
        <ul className="muted small">
          {listVaults().map((w) => (
            <li key={w.id}>
              {w.name}: {isVaultEncrypted(w.id) ? tr('encrypted') : tr('not encrypted')}
            </li>
          ))}
        </ul>
        <p className="muted small">{tr('Encryption and password are set in each vault’s settings, under Security.')}</p>
      </SettingBlock>
      {isDesktopApp() ? (
        <SettingBlock
          title={tr('Automatic lock')}
          hint={tr('Applies to every encrypted vault. Vaults without encryption do not lock.')}
        >
          <label className="vault-backup-row">
            <input
              type="checkbox"
              checked={autoLock.onWindowsLock}
              onChange={(e) =>
                patch({ autoLock: { ...autoLock, onWindowsLock: e.target.checked } })
              }
            />
            <span>{tr('Lock when Windows locks')}</span>
          </label>
          <div className="settings-select-field">
            <label>
              <span>{tr('Lock after this long without using the PC:')}</span>
              <select
                value={autoLock.idleMinutes}
                onChange={(e) =>
                  patch({ autoLock: { ...autoLock, idleMinutes: Number(e.target.value) } })
                }
              >
                {IDLE_MINUTES.map((m) => (
                  <option key={m} value={m}>
                    {m === 0 ? tr('Never') : tr('{0} min', m)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </SettingBlock>
      ) : null}
      <ChoiceBlock
        title={tr('Encrypt the all-vaults export')}
        value={draft.exportAllEncrypt}
        onChange={(exportAllEncrypt) => patch({ exportAllEncrypt })}
        options={onOff()}
      />
    </>
  )
}
