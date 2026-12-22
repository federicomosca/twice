import {
  ITEM_LIST_SORT_FIELDS,
  type ItemListSortDir,
  type ItemListSortPref,
} from '../lib/itemListSortPref'

type Props = {
  value: ItemListSortPref
  onChange: (next: ItemListSortPref) => void
}

export function ItemListSortControls({ value, onChange }: Props) {
  return (
    <div className="item-list-sort" role="group" aria-label="Sort Items">
      <label className="inline-field">
        <span>Sort items</span>
        <select
          value={value.field}
          aria-label="Sort field"
          onChange={(e) =>
            onChange({
              ...value,
              field: e.target.value as ItemListSortPref['field'],
            })
          }
        >
          {ITEM_LIST_SORT_FIELDS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <label className="inline-field">
        <span>Order</span>
        <select
          value={value.dir}
          aria-label="Sort direction"
          onChange={(e) =>
            onChange({
              ...value,
              dir: e.target.value as ItemListSortDir,
            })
          }
        >
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
      </label>
    </div>
  )
}
