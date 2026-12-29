import { useState } from 'react'
import { useItemActions } from '../../app/useItemActions'
import { getTreeProject } from '../../db/tree'
import type { Item } from '../../db/types'
import { plural } from '../../lib/i18n/plural'
import { tr } from '../../lib/i18n/tr'
import { topicStatusIconClass } from '../../lib/itemStatus'
import { IconQuickItems, IconTopic } from '../common/KindIcons'
import { PickerDialog } from '../dialogs/PickerDialog'

/** Into another Topic of its project, or among the Quick Items. */
export function MoveItemButton({ item }: { item: Item }) {
  const { move } = useItemActions()
  const [picking, setPicking] = useState(false)

  /** Where it can go: every place but the one it is in. */
  const places = () => {
    const topics = getTreeProject(item.project_id)!.topics.map(({ id, title, items }) => ({
      key: id,
      icon: <IconTopic className={topicStatusIconClass(items)} />,
      title,
      context: plural(items.length, 'item', 'items'),
    }))
    const quickItems = {
      key: '',
      icon: <IconQuickItems className="kind-icon" />,
      title: tr('Quick Items'),
      context: tr('Outside Topics'),
    }
    return [...topics, quickItems].filter(({ key }) => key !== (item.topic_id ?? ''))
  }

  return (
    <>
      <button
        type="button"
        className="ghost icon-action"
        title={tr('Move to another Topic')}
        aria-label={tr('Move to another Topic')}
        onClick={() => setPicking(true)}
      >
        <IconTopic />
      </button>
      {picking ? (
        <PickerDialog
          title={tr('Move “{0}”', item.title)}
          placeholder={tr('Search Topics…')}
          empty={tr('No matching Topics.')}
          rows={places()}
          onPick={({ key }) => {
            setPicking(false)
            move(item.id, key || null)
          }}
          onCancel={() => setPicking(false)}
        />
      ) : null}
    </>
  )
}
