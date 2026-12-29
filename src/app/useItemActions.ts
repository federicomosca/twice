import { getItem, updateItem, type ItemPatch } from '../db/items'
import { saveOrder } from '../db/rows'
import { logActivity } from '../db/timeAndActivity'
import type { Item } from '../db/types'
import { itemListSortPref } from '../lib/appPrefs'
import { tr } from '../lib/i18n/tr'
import { useApp } from './AppContext'

/** The changes to an Item that more than one page makes. */
export function useItemActions() {
  const { refresh, flash } = useApp()
  return {
    change(item: Item, patch: ItemPatch) {
      if (patch.status && patch.status !== item.status) {
        logActivity('status_changed', item.id, `${item.status} → ${patch.status}`)
      }
      updateItem(item.id, patch)
      refresh()
    },

    /** Into another Topic of its project, or among the Quick Items (null). */
    move(itemId: string, topicId: string | null) {
      if (getItem(itemId)?.topic_id === topicId) return
      updateItem(itemId, { topic_id: topicId })
      refresh()
      flash(topicId ? tr('Item moved') : tr('Item moved to Quick Items'))
    },

    /** Keep these Items in this order: the lists switch to the manual one. */
    reorder(ids: string[]) {
      saveOrder('items', ids)
      itemListSortPref.save({ field: 'manual', dir: 'asc' })
      refresh()
    },
  }
}
