import { useState } from 'react'
import type { Existing, ExistingChange } from '../../db/existing'
import { dashboardPref } from '../../lib/dashboardPref'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from '../dialogs/Dialog'

const SECTION_NAMES = {
  project_urls: 'URLs',
  project_local_paths: 'Local paths',
  project_documents: 'Documents',
}

/** What updating the records does, and what to know before. */
function describe({ key, on }: ExistingChange): { label: string; hint: string; warning?: string } {
  if (key === 'dashboard_hide_new') {
    return on
      ? { label: tr('Hide from dashboard'), hint: tr('Also those you chose to share one by one.') }
      : { label: tr('Show on dashboard'), hint: tr('Also those you hid on purpose: colleagues see them at once.') }
  }
  if (key === 'dashboard_show_notes') {
    return on
      ? {
          label: tr('Show the notes on dashboard'),
          hint: tr('Also those you hid on purpose.'),
          warning: tr('Colleagues can read all these notes at once, also those you have not reread.'),
        }
      : { label: tr('Hide the notes from dashboard'), hint: tr('Also those you had chosen to show.') }
  }
  const name = tr(SECTION_NAMES[key])
  if (!on) {
    return {
      label: tr('Turn off {0}', name),
      hint: tr('Also where you turned it on by hand. What is saved there is hidden, not deleted.'),
    }
  }
  return {
    label: tr('Turn on {0}', name),
    hint: tr('Also where you turned it off by hand.'),
    warning:
      key === 'project_urls' && dashboardPref.load().enabled
        ? tr('The links of what you share on the team dashboard become visible to colleagues at once.')
        : undefined,
  }
}

const countText = ({ projects, topics, items }: Existing) =>
  [
    { name: tr('Projects'), n: projects },
    { name: tr('Topics'), n: topics },
    { name: tr('Items'), n: items },
  ]
    .filter(({ n }) => n > 0)
    .map(({ name, n }) => `${name}: ${n}`)
    .join(', ')

type Props = {
  changes: ExistingChange[]
  /** With the changes to make on the records too: none unless ticked. */
  onSave: (chosen: ExistingChange[]) => void
  onCancel: () => void
}

/** The settings are for new records: update those already there too? */
export function ExistingRecordsDialog({ changes, onSave, onCancel }: Props) {
  const [chosen, setChosen] = useState<ExistingChange[]>([])
  return (
    <Dialog
      title={tr('Update existing records too?')}
      message={tr('The setting only changes how new records start. Tick what you also want to change in those you already have.')}
      className="choice-dialog"
      confirmLabel={chosen.length ? tr('Save and update') : tr('Save for new ones only')}
      onSubmit={() => onSave(chosen)}
      onClose={onCancel}
    >
      <div className="choice-cards">
        {changes.map((change, i) => {
          const { label, hint, warning } = describe(change)
          return (
            <label key={change.key} className="choice-card">
              <input
                type="checkbox"
                autoFocus={i === 0}
                checked={chosen.includes(change)}
                onChange={(e) =>
                  setChosen((now) => (e.target.checked ? [...now, change] : now.filter((c) => c !== change)))
                }
              />
              <span>
                <strong>{label}</strong>
                <small>{countText(change.count)}</small>
                <small>{hint}</small>
                {warning ? <small className="error-text">{warning}</small> : null}
              </span>
            </label>
          )
        })}
      </div>
    </Dialog>
  )
}
