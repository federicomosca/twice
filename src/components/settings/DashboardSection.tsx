import { useApp } from '../../app/AppContext'
import { refreshDashboard } from '../../db/dashboard'
import { revealInFolder } from '../../vault/desktopStore'
import { useDashboardPref } from '../../hooks/useDashboardPref'
import { useMissingFolder } from '../../hooks/useMissingFolder'
import type { AppLanguage } from '../../lib/appPrefs'
import { isDesktopApp } from '../../lib/desktop'
import { errorDetail } from '../../lib/errors'
import { formatDateTime } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { ErrorText } from '../common/ErrorText'
import { CreateFolderDialog } from '../dialogs/CreateFolderDialog'
import { SettingBlock } from './SettingBlock'
import type { useTeamDraft } from './useTeamDraft'

/** The read-only page for colleagues, kept in a shared folder. */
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
          <span>{tr('Keep a read-only page for colleagues')}</span>
        </label>
        <p className="muted small">{tr('Colleagues open the page in their browser from a folder synced by OneDrive, without TWICE. It lists every Item that is To do, In progress or Suspended, plus those finished in the last 7 days, unless you switch off its dashboard button: title, project, topic, people, status, type, stage, priority and dates. Notes, documents, links, accounts, emails and hours stay out. The page is not encrypted, even if this vault is.')}</p>
        <div className="vault-backup-fields">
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
        {pref.enabled ? (
          <>
            <div className="vaults-io-actions">
              <button
                type="button"
                className="ghost"
                disabled={busy || dirty}
                title={dirty ? tr('Save first') : undefined}
                onClick={() => void update()}
              >{tr('Update page now')}</button>
              {pref.lastPath ? (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    revealInFolder(pref.lastPath!).catch((err) =>
                      flash(errorDetail(err)),
                    )
                  }}
                >{tr('Show page in folder')}</button>
              ) : null}
            </div>
            <p className="muted small">
              {pref.lastWriteAt
                ? tr('Last update: {0}. ', formatDateTime(pref.lastWriteAt))
                : tr('Not written yet. ')}{tr('It follows your changes within 30 seconds while TWICE is open.')}</p>
          </>
        ) : null}
        <ErrorText>{team.folder.error ?? updateCheck.error}</ErrorText>
        <CreateFolderDialog folder={updateCheck} onCreated={() => void refreshDashboard()} />
        <ErrorText>{pref.lastError ? tr('Team dashboard: ') + pref.lastError : null}</ErrorText>
      </div>
    </SettingBlock>
  )
}
