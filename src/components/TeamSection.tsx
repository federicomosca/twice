import { useState, useSyncExternalStore } from 'react'
import {
  getDashboardVersion,
  refreshDashboard,
  stopDashboard,
  subscribeDashboard,
} from '../db/dashboard'
import {
  isDesktopApp,
  openExternalUrl,
  revealInFolder,
} from '../db/desktopStore'
import { listPeople, newPerson, savePeople } from '../db/people'
import type { Person } from '../db/types'
import {
  loadDashboardPref,
  saveDashboardPref,
  type DashboardLanguage,
  type DashboardPref,
} from '../lib/dashboardPref'
import { formatDateTime } from '../lib/formatDate'
import { useMissingFolder } from '../hooks/useMissingFolder'
import { ConfirmDialog } from './ConfirmDialog'
import { IconPlus, IconTrash } from './KindIcons'
import { SettingsSectionCard, useSectionDraft } from './settingsSection'
import { tr } from '../lib/i18n/tr'

/** Settings and outcome of the active vault's dashboard, kept up to date. */
export function useDashboardPref(): DashboardPref {
  useSyncExternalStore(subscribeDashboard, getDashboardVersion)
  return loadDashboardPref()
}

type TeamDraft = {
  people: Person[]
  enabled: boolean
  folder: string
  language: DashboardLanguage
}

function savedTeamDraft(): TeamDraft {
  const people = listPeople()
  const { enabled, folder, language } = loadDashboardPref()
  return {
    // The owner's row is always there to fill in.
    people: people.some((p) => p.is_me) ? people : [newPerson(true), ...people],
    enabled,
    folder,
    language,
  }
}

/** Draft of the Team settings; the page's Save / Cancel drives it. */
export function useTeamDraft() {
  const [saved, setSaved] = useState(savedTeamDraft)
  const draft = useSectionDraft(saved)
  const save = () =>
    draft.save((d) => {
      const wasEnabled = loadDashboardPref().enabled
      savePeople(d.people)
      saveDashboardPref({
        enabled: d.enabled,
        folder: d.folder.trim(),
        language: d.language,
      })
      if (d.enabled) void refreshDashboard()
      else if (wasEnabled) void stopDashboard()
      setSaved(savedTeamDraft())
    })
  const folderCheck = useMissingFolder()

  /** True when the page can be saved now. */
  const checkFolder = async (): Promise<boolean> => {
    folderCheck.clearError()
    const d = draft.draft
    const folder = d.folder.trim()
    if (!draft.dirty || !isDesktopApp() || !d.enabled || !folder) return true
    return folderCheck.check(folder)
  }

  return {
    draft,
    save,
    dirty: draft.dirty,
    cancel: () => {
      folderCheck.clearError()
      draft.cancel()
    },
    checkFolder,
    folderCheck,
  }
}

type Controller = ReturnType<typeof useTeamDraft>

/** Teams opens the chat from the address; nothing is sent by TWICE. */
function openTeamsChat(email: string): Promise<void> {
  return openExternalUrl(
    `https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(email)}`,
  )
}

const EMAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/

export function PeopleSection({
  busy,
  onFlash,
  controller: { draft },
}: {
  busy?: boolean
  onFlash: (message: string) => void
  controller: Controller
}) {
  const { people } = draft.draft
  const setPeople = (next: Person[]) =>
    draft.setDraft({ ...draft.draft, people: next })
  const update = (id: string, patch: Partial<Person>) =>
    setPeople(people.map((p) => (p.id === id ? { ...p, ...patch } : p)))

  return (
    <SettingsSectionCard
      title={tr('People')}
      hint={tr('Who you can assign Topics and Items to. It is an address book: nobody gets an account or a message.')}
      showActions={false}
    >
      <ul className="team-people">
        {people.map((p) => {
          return (
            <li key={p.id}>
              <input
                type="text"
                value={p.name}
                disabled={busy}
                placeholder={p.is_me ? tr('Your name') : tr('Name')}
                aria-label={p.is_me ? tr('Your name') : tr('Colleague name')}
                onChange={(e) => update(p.id, { name: e.target.value })}
              />
              <input
                type="text"
                value={p.role}
                disabled={busy}
                placeholder={tr('Role (optional)')}
                aria-label={p.is_me ? tr('Your role') : tr('Colleague role')}
                onChange={(e) => update(p.id, { role: e.target.value })}
              />
              <input
                type="email"
                value={p.email}
                disabled={busy}
                placeholder={tr('Email (optional)')}
                aria-label={p.is_me ? tr('Your email') : tr('Colleague email')}
                onChange={(e) => update(p.id, { email: e.target.value })}
              />
              {p.is_me ? (
                <span className="muted small team-people-you">{tr('You')}</span>
              ) : (
                <span className="team-people-actions">
                  <button
                    type="button"
                    className="ghost"
                    disabled={!EMAIL.test(p.email.trim())}
                    title={tr('Open a Teams chat with this person')}
                    onClick={() => {
                      openTeamsChat(p.email.trim()).catch((err) =>
                        onFlash(err instanceof Error ? err.message : String(err)),
                      )
                    }}
                  >{tr('Teams')}</button>
                  <button
                    type="button"
                    className="ghost danger icon-action"
                    title={tr('Remove')}
                    aria-label={tr('Remove {0}', p.name || tr('colleague'))}
                    disabled={busy}
                    onClick={() =>
                      setPeople(people.filter((other) => other.id !== p.id))
                    }
                  >
                    <IconTrash className="kind-icon" />
                  </button>
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <div className="workspaces-io-actions">
        <button
          type="button"
          className="add-action"
          disabled={busy}
          onClick={() => setPeople([...people, newPerson()])}
        >
          <IconPlus className="kind-icon" />{tr('Colleague')}</button>
      </div>
      <p className="muted small">{tr('Removing someone also removes them from their Topics and Items.')}</p>
    </SettingsSectionCard>
  )
}

export function DashboardSection({
  busy,
  onFlash,
  controller: { draft, folderCheck: saveCheck },
}: {
  busy?: boolean
  onFlash: (message: string) => void
  controller: Controller
}) {
  const pref = useDashboardPref()
  const updateCheck = useMissingFolder()
  const update = async () => {
    const folder = draft.draft.folder.trim()
    // An empty folder is reported by the update itself.
    if (!folder || (await updateCheck.check(folder))) await refreshDashboard()
  }
  if (!isDesktopApp()) {
    return (
      <SettingsSectionCard
        title={tr('Team dashboard')}
        hint={tr('Available in the desktop app only: the browser version cannot write to a folder.')}
        showActions={false}
      >
        {null}
      </SettingsSectionCard>
    )
  }

  const d = draft.draft
  return (
    <SettingsSectionCard title={tr('Team dashboard')} showActions={false}>
      <div className="vault-backup">
        <label className="vault-backup-row">
          <input
            type="checkbox"
            checked={d.enabled}
            disabled={busy}
            onChange={(e) => draft.setDraft({ ...d, enabled: e.target.checked })}
          />
          <span>{tr('Keep a read-only page for colleagues')}</span>
        </label>
        <p className="muted small">{tr('Colleagues open the page in their browser from a folder synced by OneDrive, without TWICE. It lists every Item that is To do, In progress or Suspended, plus those finished in the last 7 days, unless you switch off its dashboard button: title, project, topic, people, status, type, stage, priority and dates. Notes, documents, links, accounts, emails and hours stay out. The page is not encrypted, even if this vault is.')}</p>
        <div className="vault-backup-fields">
          <label className="vault-backup-folder">
            <span className="muted small">{tr('Shared folder (must exist)')}</span>
            <input
              type="text"
              value={d.folder}
              disabled={busy || !d.enabled}
              placeholder={tr('C:\\Users\\you\\OneDrive\\Team')}
              onChange={(e) => draft.setDraft({ ...d, folder: e.target.value })}
            />
          </label>
          <label>
            <span className="muted small">{tr('Page language')}</span>
            <select
              value={d.language}
              disabled={busy || !d.enabled}
              onChange={(e) =>
                draft.setDraft({
                  ...d,
                  language: e.target.value as DashboardLanguage,
                })
              }
            >
              <option value="it">{tr('Italiano')}</option>
              <option value="en">{tr('English')}</option>
            </select>
          </label>
        </div>
        {pref.enabled ? (
          <>
            <div className="workspaces-io-actions">
              <button
                type="button"
                className="ghost"
                disabled={busy || draft.dirty}
                title={draft.dirty ? tr('Save first') : undefined}
                onClick={() => void update()}
              >{tr('Update page now')}</button>
              {pref.lastPath ? (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    revealInFolder(pref.lastPath!).catch((err) =>
                      onFlash(err instanceof Error ? err.message : String(err)),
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
        {saveCheck.error ?? updateCheck.error ? (
          <p className="vault-backup-error" role="alert">
            {saveCheck.error ?? updateCheck.error}
          </p>
        ) : null}
        {updateCheck.missing ? (
          <ConfirmDialog
            title={tr('Create the folder?')}
            message={tr('This folder does not exist: {0}', updateCheck.missing)}
            confirmLabel={tr('Create')}
            danger={false}
            onCancel={updateCheck.dismiss}
            onConfirm={() =>
              void updateCheck.create().then((ok) => {
                if (ok) void refreshDashboard()
              })
            }
          />
        ) : null}
        {pref.lastError ? (
          <p className="vault-backup-error" role="alert">{tr('Team dashboard: ')}{pref.lastError}
          </p>
        ) : null}
      </div>
    </SettingsSectionCard>
  )
}
