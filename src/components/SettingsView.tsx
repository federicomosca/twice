import { useEffect, useState } from 'react'
import { getAppVersionLabel, type UpdateCheckResult } from '../lib/appUpdater'
import { isDesktopApp } from '../lib/desktop'
import { tr } from '../lib/i18n/tr'
import { pageHelpPref } from '../lib/pageHelp'
import { defaultShortcuts } from '../lib/shortcutPref'
import { PageHelp } from './PageHelp'
import { PaneBackNav } from './PaneBackNav'
import { AppearanceSettings } from './settings/AppearanceSettings'
import { BehaviourSettings } from './settings/BehaviourSettings'
import { DataSettings } from './settings/DataSettings'
import { GeneralSettings } from './settings/GeneralSettings'
import { loadPrefs, savePrefs, type Prefs } from './settings/prefsDraft'
import { SecuritySettings } from './settings/SecuritySettings'
import { UpdateSettings } from './settings/UpdateSettings'
import { SettingsPageActions, SettingsSections, sameJson, useSectionDraft } from './settingsSection'
import { ShortcutSettings } from './ShortcutSettings'

type Props = {
  /** The sidebar shows a badge when there is a new version. */
  onUpdateCheck: (result: UpdateCheckResult) => void
}

/** The preferences of the app on this PC. Nothing applies until Save. */
export function SettingsView({ onUpdateCheck }: Props) {
  const [saved, setSaved] = useState(loadPrefs)
  const prefs = useSectionDraft(saved)
  const { draft } = prefs
  const patch = (next: Partial<Prefs>) => prefs.setDraft((d) => ({ ...d, ...next }))
  // The “?” can be turned off from the notice while this page has a draft.
  useEffect(
    () =>
      pageHelpPref.subscribe(() => {
        setSaved(loadPrefs())
        patch({ pageHelp: pageHelpPref.load() })
      }),
    [],
  )
  const [section, setSection] = useState('')
  const [version, setVersion] = useState('…')
  useEffect(() => {
    if (isDesktopApp()) void getAppVersionLabel().then(setVersion)
  }, [])

  const forSection = { draft, patch }
  return (
    <div className="pane settings-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav />
          <div className="page-title">
            <h1>{tr('Settings')}</h1>
            <PageHelp page="settings" />
          </div>
        </div>
      </header>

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
        dirty={prefs.dirty}
        onSave={() =>
          prefs.save((next) => {
            savePrefs(next)
            setSaved(loadPrefs())
          })
        }
        onCancel={prefs.cancel}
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
