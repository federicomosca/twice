import { usePref } from '../../hooks/usePref'
import { ITEM_LIST_SORT_FIELDS, itemListSortPref, type ItemListSortPref } from '../../lib/appPrefs'
import { tr } from '../../lib/i18n/tr'

/** How the lists of Items are sorted: one choice for all of them. */
export function ItemListSortControls() {
  const [sort, setSort] = usePref(itemListSortPref)
  return (
    <div className="item-list-sort" role="group" aria-label={tr('Sort Items')}>
      <label className="inline-field">
        <span>{tr('Sort items')}</span>
        <select
          value={sort.field}
          aria-label={tr('Sort field')}
          onChange={(e) => setSort({ ...sort, field: e.target.value as ItemListSortPref['field'] })}
        >
          {ITEM_LIST_SORT_FIELDS.map((f) => (
            <option key={f.value} value={f.value}>
              {tr(f.label)}
            </option>
          ))}
        </select>
      </label>
      <label className="inline-field" hidden={sort.field === 'manual'}>
        <span>{tr('Order')}</span>
        <select
          value={sort.dir}
          aria-label={tr('Sort direction')}
          onChange={(e) => setSort({ ...sort, dir: e.target.value as ItemListSortPref['dir'] })}
        >
          <option value="asc">{tr('Ascending')}</option>
          <option value="desc">{tr('Descending')}</option>
        </select>
      </label>
    </div>
  )
}
