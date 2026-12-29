import { useEffect, useState } from 'react'
import { getAppVersionLabel, type UpdateCheckResult } from '../../lib/appUpdater'
import { isDesktopApp } from '../../lib/desktop'
import { tr } from '../../lib/i18n/tr'
import { pageHelpPref } from '../../lib/pageHelp'
import { defaultShortcuts } from '../../lib/shortcutPref'
import { usePref } from '../../hooks/usePref'
import { AppearanceSettings } from './AppearanceSettings'
import { BehaviourSettings } from './BehaviourSettings'
import { DataSettings } from './DataSettings'
import { GeneralSettings } from './GeneralSettings'
import { loadPrefs, savePrefs } from './prefsDraft'
import { SecuritySettings } from './SecuritySettings'
import { UpdateSettings } from './UpdateSettings'
import { SettingsPageActions, SettingsSections } from './SettingsSections'
import { ShortcutSettings } from './ShortcutSettings'
import { sameJson, useDraft } from './useDraft'
import { PageHeader } from '../common/PageHeader'

type Props = {
  /** The sidebar shows a badge when there is a new version. */
  onUpdateCheck: (result: UpdateCheckResult) => void
}

/** The preferences of the app on this PC. Nothing applies until Save. */
export function SettingsView({ onUpdateCheck }: Props) {
  // The “?” can also be turned off from its own notice, while this page is open.
  usePref(pageHelpPref)
  const saved = loadPrefs()
  const { draft, dirty, patch, save, cancel } = useDraft(saved)
  const [section, setSection] = useState('')
  const [version, setVersion] = useState('…')
  useEffect(() => {
    if (isDesktopApp()) void getAppVersionLabel().then(setVersion)
  }, [])

  const forSection = { draft, patch }
  return (
    <div className="pane settings-pane">
      <PageHeader title={tr('Settings')} help="settings" />

      <div className="settings-one-col">
        <SettingsSections
          onSectionChange={setSection}
          sections={[
            {
              id: 'general',
              label: tr('General'),
              content: <GeneralSettings {...forSection} version={version} />,
            },
            {
              id: 'appearance',
              label: tr('Appearance'),
              content: <AppearanceSettings {...forSection} />,
            },
            {
              id: 'behaviour',
              label: tr('Behaviour'),
              content: <BehaviourSettings {...forSection} />,
            },
            {
              id: 'shortcuts',
              label: tr('Shortcuts'),
              dirty: !sameJson(draft.shortcuts, saved.shortcuts),
              content: (
                <ShortcutSettings
                  value={draft.shortcuts}
                  onChange={(shortcuts) => patch({ shortcuts })}
                />
              ),
            },
            {
              id: 'updates',
              label: tr('App updates'),
              content: (
                <UpdateSettings {...forSection} version={version} onCheck={onUpdateCheck} />
              ),
            },
            {
              id: 'security',
              label: tr('Security'),
              content: <SecuritySettings {...forSection} />,
            },
            {
              id: 'data',
              label: tr('Data'),
              content: <DataSettings encrypt={draft.exportAllEncrypt} />,
            },
          ]}
        />
      </div>
      <SettingsPageActions
        dirty={dirty}
        onSave={() => save(savePrefs)}
        onCancel={cancel}
        start={
          section === 'shortcuts' ? (
            <button type="button" onClick={() => patch({ shortcuts: defaultShortcuts() })}>
              {tr('Restore defaults')}
            </button>
          ) : null
        }
      />
    </div>
  )
}
