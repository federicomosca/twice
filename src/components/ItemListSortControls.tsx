import {
  ITEM_LIST_SORT_FIELDS,
  type ItemListSortDir,
  type ItemListSortPref,
} from '../lib/itemListSortPref'
import { tr } from '../lib/i18n/tr'

type Props = {
  value: ItemListSortPref
  onChange: (next: ItemListSortPref) => void
}

export function ItemListSortControls({ value, onChange }: Props) {
  return (
    <div className="item-list-sort" role="group" aria-label={tr('Sort Items')}>
      <label className="inline-field">
        <span>{tr('Sort items')}</span>
        <select
          value={value.field}
          aria-label={tr('Sort field')}
          onChange={(e) =>
            onChange({
              ...value,
              field: e.target.value as ItemListSortPref['field'],
            })
          }
        >
          {ITEM_LIST_SORT_FIELDS.map((f) => (
            <option key={f.value} value={f.value}>
              {tr(f.label)}
            </option>
          ))}
        </select>
      </label>
      <label className="inline-field" hidden={value.field === 'manual'}>
        <span>{tr('Order')}</span>
        <select
          value={value.dir}
          aria-label={tr('Sort direction')}
          onChange={(e) =>
            onChange({
              ...value,
              dir: e.target.value as ItemListSortDir,
            })
          }
        >
          <option value="asc">{tr('Ascending')}</option>
          <option value="desc">{tr('Descending')}</option>
        </select>
      </label>
    </div>
  )
}
