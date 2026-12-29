import { tr } from '../../lib/i18n/tr'
import { IconMoon, IconSun } from '../common/KindIcons'
import type { SectionProps } from './prefsDraft'
import { ChoiceBlock } from './SettingBlock'

export function AppearanceSettings({ draft, patch }: SectionProps) {
  return (
    <>
      <ChoiceBlock
        title={tr('Theme')}
        value={draft.theme}
        onChange={(theme) => patch({ theme })}
        options={[
          { value: 'light', label: tr('Light'), Icon: IconSun },
          { value: 'dark', label: tr('Dark'), Icon: IconMoon },
        ]}
      />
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
