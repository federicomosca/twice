import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { updateProject } from '../../db/projects'
import type { Project } from '../../db/types'
import { plural } from '../../lib/i18n/plural'
import { tr } from '../../lib/i18n/tr'
import { IconAccount } from '../common/KindIcons'
import { PickerDialog } from '../dialogs/PickerDialog'

/** The account of a project: opens the choice. */
export function ProjectAccountButton({ project }: { project: Project }) {
  const { tree, refresh, flash } = useApp()
  const [picking, setPicking] = useState(false)
  const account = tree.accounts.find((a) => a.id === project.account_id)
  const label = tr('Account: {0}', account?.name ?? tr('none'))

  /** All but the one it has. */
  const choices = [
    ...tree.accounts.map(({ id, name, projects }) => ({
      key: id,
      title: name,
      context: plural(projects.length, 'project', 'projects'),
    })),
    { key: '', title: tr('No account'), context: tr('Outside Accounts') },
  ]
    .filter(({ key }) => key !== (project.account_id ?? ''))
    .map((row) => ({ ...row, icon: <IconAccount className="kind-icon" /> }))

  return (
    <>
      <button
        type="button"
        className="ghost icon-action"
        title={label}
        aria-label={label}
        onClick={() => setPicking(true)}
      >
        <IconAccount />
      </button>
      {picking ? (
        <PickerDialog
          title={tr('Account of “{0}”', project.name)}
          placeholder={tr('Search Accounts…')}
          empty={tr('No matching Accounts.')}
          rows={choices}
          onPick={({ key }) => {
            setPicking(false)
            updateProject(project.id, { account_id: key || null })
            refresh()
            flash(key ? tr('Account updated') : tr('Account cleared'))
          }}
          onCancel={() => setPicking(false)}
        />
      ) : null}
    </>
  )
}
