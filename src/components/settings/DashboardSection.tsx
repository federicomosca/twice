import { useApp } from '../../app/AppContext'
import { refreshDashboard } from '../../db/dashboard'
import { revealInFolder } from '../../vault/desktopStore'
import { useDashboardPref } from '../../hooks/useDashboardPref'
import { useMissingFolder } from '../../hooks/useMissingFolder'
import type { AppLanguage } from '../../lib/appPrefs'
import { isDesktopApp } from '../../lib/desktop'
import { errorDetail } from '../../lib/errors'
import { PAGE_NAME } from '../../lib/dashboard/page'
import { formatDateTime } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { ErrorText } from '../common/ErrorText'
import { CreateFolderDialog } from '../dialogs/CreateFolderDialog'
import { SettingBlock, SwitchRow } from './SettingBlock'
import type { useTeamDraft } from './useTeamDraft'

/** What this vault shares on the page of the team. */
export function DashboardSection({ team }: { team: ReturnType<typeof useTeamDraft> }) {
  const {
    flash,
    vault: { busy },
  } = useApp()
  const pref = useDashboardPref()
  const updateCheck = useMissingFolder()
  const update = async () => {
    const folder = team.draft.folder.trim()
    // An empty folder is reported by the update itself.
    if (!folder || (await updateCheck.check(folder))) await refreshDashboard()
  }
  if (!isDesktopApp()) {
    return (
      <SettingBlock
        title={tr('Team dashboard')}
        hint={tr('Available in the desktop app only: the browser version cannot write to a folder.')}
      />
    )
  }

  const { draft, dirty, patch } = team
  return (
    <SettingBlock title={tr('Team dashboard')}>
      <div className="vault-backup">
        <label className="vault-backup-row">
          <input
            type="checkbox"
            checked={draft.enabled}
            disabled={busy}
            onChange={(e) => patch({ enabled: e.target.checked })}
          />
          <span>{tr('Share my work on the team dashboard')}</span>
        </label>
        <p className="muted small">{tr('The page {0}, in a folder synced by OneDrive, shows the work of each colleague who shares the same folder in TWICE. Anyone can open it in the browser, also without TWICE. Yours lists the Topics still open, the Items To do, In progress or Suspended and what was finished in the last 7 days, unless you hide them: title, project and whether it is HOT, status, type, stage, priority, dates, related Items and the web links in their URL section. Notes are there only where you show them. Accounts, documents, local paths, emails and hours stay out. The page and the data are not encrypted, even if this vault is.', PAGE_NAME)}</p>
        <div className="vault-backup-fields">
          <label>
            <span className="muted small">{tr('Your name')}</span>
            <input
              type="text"
              value={draft.name}
              disabled={busy || !draft.enabled}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <label className="vault-backup-folder">
            <span className="muted small">{tr('Shared folder (must exist)')}</span>
            <input
              type="text"
              value={draft.folder}
              disabled={busy || !draft.enabled}
              placeholder={tr('C:\\Users\\you\\OneDrive\\Team')}
              onChange={(e) => patch({ folder: e.target.value })}
            />
          </label>
          <label>
            <span className="muted small">{tr('Page language')}</span>
            <select
              value={draft.language}
              disabled={busy || !draft.enabled}
              onChange={(e) => patch({ language: e.target.value as AppLanguage })}
            >
              <option value="it">{tr('Italiano')}</option>
              <option value="en">{tr('English')}</option>
            </select>
          </label>
        </div>
        <SwitchRow
          label={tr('Share new Topics and Items')}
          hint={tr('The Items of a Topic follow their Topic. When you save, you can update those you already have too.')}
          value={!draft.dashboard_hide_new}
          disabled={busy || !draft.enabled}
          onChange={(on) => patch({ dashboard_hide_new: !on })}
        />
        <SwitchRow
          label={tr('Show the notes of new Topics and Items')}
          hint={tr('You can change it on each Topic and Item, with the button next to the dashboard one.')}
          value={draft.dashboard_show_notes}
          disabled={busy || !draft.enabled}
          onChange={(dashboard_show_notes) => patch({ dashboard_show_notes })}
        />
        {pref.enabled ? (
          <>
            <div className="vaults-io-actions">
              <button
                type="button"
                className="ghost"
                disabled={busy || dirty}
                title={dirty ? tr('Save first') : undefined}
                onClick={() => void update()}
              >{tr('Update now')}</button>
              {pref.lastPath ? (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    revealInFolder(pref.lastPath!.replace(/[^\\/]+$/, PAGE_NAME)).catch((err) =>
                      flash(errorDetail(err)),
                    )
                  }}
                >{tr('Show page in folder')}</button>
              ) : null}
            </div>
            <p className="muted small">
              {pref.lastWriteAt
                ? tr('Last update: {0}. ', formatDateTime(pref.lastWriteAt))
                : tr('Not written yet. ')}{tr('It follows your changes within 10 seconds while TWICE is open. The open page reloads by itself every 30 seconds.')}</p>
          </>
        ) : null}
        <ErrorText>{team.folder.error ?? updateCheck.error}</ErrorText>
        <CreateFolderDialog folder={updateCheck} onCreated={() => void refreshDashboard()} />
        <ErrorText>{pref.lastError ? tr('Team dashboard: ') + pref.lastError : null}</ErrorText>
      </div>
    </SettingBlock>
  )
}
