import { IDLE_FLASH_MINUTES, type CloseBehavior } from '../../lib/appPrefs'
import { isDesktopApp } from '../../lib/desktop'
import { tr } from '../../lib/i18n/tr'
import { DurationFields } from '../time/DurationFields'
import type { SectionProps } from './prefsDraft'
import { ChoiceBlock } from './SettingBlock'
import { WeekdayFields } from './WeekdayFields'

export function BehaviourSettings({ draft, patch }: SectionProps) {
  return (
    <>
      <ChoiceBlock
        title={tr('Taskbar idle flash')}
        hint={tr('Flash the taskbar when no timer has been running for a while.')}
        value={draft.idleTaskbarFlash}
        onChange={(idleTaskbarFlash) => patch({ idleTaskbarFlash })}
      >
        {draft.idleTaskbarFlash ? (
          <div className="settings-select-field">
            <label>
              <span>{tr('Time without a timer')}</span>
              <select
                value={draft.idleFlashMinutes}
                onChange={(e) => patch({ idleFlashMinutes: Number(e.target.value) })}
              >
                {IDLE_FLASH_MINUTES.map((m) => (
                  <option key={m} value={m}>
                    {tr('{0} min', m)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}
      </ChoiceBlock>
      <ChoiceBlock
        title={tr('Office arrival prompt')}
        hint={tr('Ask for the arrival time on the first open of the day.')}
        value={draft.officeArrival}
        onChange={(officeArrival) => patch({ officeArrival })}
      >
        {draft.officeArrival ? (
          <>
            <WeekdayFields
              days={draft.officeAskDays}
              onChange={(officeAskDays) => patch({ officeAskDays })}
            />
            <DurationFields
              minutes={draft.officeMinutes}
              onChange={(officeMinutes) => patch({ officeMinutes })}
            />
          </>
        ) : null}
      </ChoiceBlock>
      <ChoiceBlock
        title={tr('Help on every page')}
        hint={tr('The “?” next to each page title.')}
        value={draft.pageHelp}
        onChange={(pageHelp) => patch({ pageHelp })}
      />
      <ChoiceBlock
        title={tr('Open at Windows login')}
        value={draft.openAtLogin}
        onChange={(openAtLogin) => patch({ openAtLogin })}
      />
      {isDesktopApp() ? (
        <ChoiceBlock<CloseBehavior | ''>
          title={tr('Close window')}
          // Empty until the user has chosen, here or when closing the window.
          value={draft.closeBehavior ?? ''}
          onChange={(closeBehavior) => patch({ closeBehavior: closeBehavior || null })}
          options={[
            {
              value: 'background',
              label: tr('Background'),
              title: tr('Hide to the system tray (open again from the tray)'),
            },
            {
              value: 'quit',
              label: tr('Quit'),
              title: tr('Exit the app when the window closes'),
            },
          ]}
        />
      ) : null}
    </>
  )
}
