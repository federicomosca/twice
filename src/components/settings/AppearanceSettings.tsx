import { tr } from '../../lib/i18n/tr'
import { IconMoon, IconSun } from '../common/KindIcons'
import type { SectionProps } from './prefsDraft'
import { ChoiceBlock, SettingBlock } from './SettingBlock'

export function AppearanceSettings({ draft, patch }: SectionProps) {
  const themes = [
    { value: 'light', label: tr('Light'), Icon: IconSun },
    { value: 'dark', label: tr('Dark'), Icon: IconMoon },
  ] as const
  return (
    <>
      <SettingBlock title={tr('Theme')}>
        <div className="settings-chips" role="radiogroup" aria-label={tr('Appearance')}>
          {themes.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={draft.theme === value}
              aria-label={label}
              title={label}
              className={`settings-chip settings-chip-icon${draft.theme === value ? ' on' : ''}`}
              onClick={() => patch({ theme: value })}
            >
              <Icon className="kind-icon" />
            </button>
          ))}
        </div>
      </SettingBlock>
      <ChoiceBlock
        title={tr('Language')}
        value={draft.language}
        onChange={(language) => patch({ language })}
        options={[
          { value: 'en', label: 'English' },
          { value: 'it', label: 'Italiano' },
        ]}
      />
      <ChoiceBlock
        title={tr('Spellcheck')}
        value={draft.spellcheck}
        onChange={(spellcheck) => patch({ spellcheck })}
        options={[
          { value: false, label: tr('Off'), title: tr('Spellcheck off') },
          { value: true, label: tr('On'), title: tr('Use the browser dictionary') },
        ]}
      />
    </>
  )
}
