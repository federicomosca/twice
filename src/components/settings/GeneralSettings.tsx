import {
  DEFAULT_PAGES,
  type DefaultPage,
  type VaultMode,
} from '../../lib/appPrefs'
import { isDesktopApp } from '../../lib/desktop'
import { tr } from '../../lib/i18n/tr'
import { navTitle } from '../../lib/navLabel'
import { APP_VERSION } from '../../lib/releases'
import type { SectionProps } from './prefsDraft'
import { ChoiceBlock, SettingBlock } from './SettingBlock'

/** The page the app opens on, as the sidebar names it. */
function defaultPageLabel(page: DefaultPage): string {
  if (page === 'last') return tr('Last page')
  if (page === 'accounts') return tr('Accounts')
  if (page === 'projects') return tr('Projects')
  return navTitle({ kind: page })
}

export function GeneralSettings({ draft, patch }: SectionProps) {
  return (
    <>
      <SettingBlock title={tr('About')}>
        <p className="muted small">
          <strong>{tr('TWICE')}</strong>
          {isDesktopApp() ? (
            <>
              {' '}
              <code>v{APP_VERSION}</code>
            </>
          ) : null}
        </p>
      </SettingBlock>
      <SettingBlock title={tr('Open at start')}>
        <div className="settings-select-field">
          <select
            aria-label={tr('Open at start')}
            value={draft.defaultPage}
            onChange={(e) => patch({ defaultPage: e.target.value as DefaultPage })}
          >
            {DEFAULT_PAGES.map((page) => (
              <option key={page} value={page}>
                {defaultPageLabel(page)}
              </option>
            ))}
          </select>
        </div>
      </SettingBlock>
      <ChoiceBlock<VaultMode>
        title={tr('Vault mode')}
        hint={tr('Single: one vault. Multi: create and switch between vaults.')}
        value={draft.vaultMode}
        onChange={(vaultMode) => patch({ vaultMode })}
        options={[
          { value: 'single', label: tr('Single') },
          { value: 'multi', label: tr('Multi') },
        ]}
      />
      <ChoiceBlock
        title={tr('Open on create')}
        hint={tr('Open a record right after creating it.')}
        value={draft.openOnCreate}
        onChange={(openOnCreate) => patch({ openOnCreate })}
        options={[
          { value: true, label: tr('On'), title: tr('Navigate to the new record') },
          { value: false, label: tr('Off'), title: tr('Stay on the current view') },
        ]}
      />
    </>
  )
}
