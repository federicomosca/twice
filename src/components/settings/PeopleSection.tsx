import { useApp } from '../../app/AppContext'
import { openExternalUrl } from '../../vault/desktopStore'
import { newPerson } from '../../db/people'
import type { Person } from '../../db/types'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import { AddButton } from '../common/AddButton'
import { DeleteButton } from '../common/DeleteButton'
import { SettingBlock } from './SettingBlock'
import type { useTeamDraft } from './useTeamDraft'

/** Teams opens the chat from the address; nothing is sent by TWICE. */
function openTeamsChat(email: string): Promise<void> {
  return openExternalUrl(
    `https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(email)}`,
  )
}

const EMAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/

/** The colleagues one can give Topics and Items to, as an address book. */
export function PeopleSection({ team }: { team: ReturnType<typeof useTeamDraft> }) {
  const {
    flash,
    vault: { busy },
  } = useApp()
  const { people } = team.draft
  const setPeople = (next: Person[]) => team.patch({ people: next })
  const update = (id: string, patch: Partial<Person>) =>
    setPeople(people.map((p) => (p.id === id ? { ...p, ...patch } : p)))

  return (
    <SettingBlock
      title={tr('People')}
      hint={tr('Who you can assign Topics and Items to. It is an address book: nobody gets an account or a message.')}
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
                        flash(errorDetail(err)),
                      )
                    }}
                  >{tr('Teams')}</button>
                  <DeleteButton
                    title={tr('Remove')}
                    label={tr('Remove {0}', p.name || tr('colleague'))}
                    disabled={busy}
                    onClick={() =>
                      setPeople(people.filter((other) => other.id !== p.id))
                    }
                  />
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <div className="vaults-io-actions">
        <AddButton disabled={busy} onClick={() => setPeople([...people, newPerson()])}>
          {tr('Colleague')}
        </AddButton>
      </div>
      <p className="muted small">{tr('Removing someone also removes them from their Topics and Items.')}</p>
    </SettingBlock>
  )
}
