import type { Item, ItemPriority } from '../../db/types'
import { getVaultEntityConfig } from '../../db/vaultConfig'
import { topicHasPriority } from '../../lib/itemStatus'
import { IconPriority1, IconPriority2, IconPriority3 } from './KindIcons'
import { tr } from '../../lib/i18n/tr'

const ICONS = { 1: IconPriority1, 2: IconPriority2, 3: IconPriority3 }

/** The coloured diamond of a priority: 1 the highest, 3 the lowest. */
export function PriorityMark({ level, title, size = 12 }: { level: ItemPriority; title?: string; size?: number }) {
  const Icon = ICONS[level]
  return <Icon className="priority-mark" title={title} size={size} />
}

/**
 * The diamond of a Topic in a list: only for priority 1, and (given its Items)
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
