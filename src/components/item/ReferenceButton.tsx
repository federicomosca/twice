import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { placeText, type Destination } from '../../db/placeText'
import type { Item } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { IconBook } from '../common/KindIcons'
import { DestinationDialog } from '../dialogs/DestinationDialog'

/** What an Item taught: its title and notes in a Book or in the Knowledge, with a link to it. */
export function ReferenceButton({ item }: { item: Item }) {
  const { open, refresh, flash } = useApp()
  const [picking, setPicking] = useState(false)

  const create = (to: Destination) => {
    open(placeText({ title: item.title, body: item.body, source_item_id: item.id }, to))
    refresh()
    flash(tr('Reference created'))
  }

  return (
    <>
      <button
        type="button"
        className="ghost icon-action"
        title={tr('Learnt something: create a reference in a Book or in Knowledge')}
        aria-label={tr('Learnt something')}
        onClick={() => setPicking(true)}
      >
        <IconBook className="kind-icon" />
      </button>
      {picking ? (
        <DestinationDialog
          title={tr('Create a reference to “{0}”', item.title)}
          confirmLabel={tr('Create')}
          project={item.project_id}
          area={item.title}
          hint={() => tr('It has the title and the notes of the Item, and a link to go back to it.')}
          onPick={create}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </>
  )
}
