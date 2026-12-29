import type { Item, ItemPriority } from '../../db/types'
import { getVaultEntityConfig } from '../../db/vaultConfig'
import { topicHasPriority } from '../../lib/itemStatus'
import { IconPriority } from './KindIcons'
import { tr } from '../../lib/i18n/tr'

/** The mark of a priority: 1 the highest, 3 the lowest. */
export function PriorityMark({ level, title, size = 12 }: { level: ItemPriority; title?: string; size?: number }) {
  return <IconPriority level={level} className="priority-mark" title={title} size={size} />
}

/**
 * The mark of a Topic in a list: only for priority 1, and (given its Items)
 * not once they are all done or suspended.
 */
export function TopicPriorityMark({
  priority,
  items,
}: {
  priority: ItemPriority
  items?: Pick<Item, 'status'>[]
}) {
  if (
    priority !== 1 ||
    !getVaultEntityConfig().topic_priority ||
    (items && !topicHasPriority(items))
  ) {
    return null
  }
  return <PriorityMark level={1} title={tr('Priority 1')} />
}
