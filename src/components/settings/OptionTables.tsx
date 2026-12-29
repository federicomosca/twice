import {
  optionLabel,
  type LabeledOption,
  type PriorityOption,
} from '../../lib/workspaceEntityConfig'
import type { ArtifactTagEdit } from '../../db/vaultConfig'
import { tr } from '../../lib/i18n/tr'
import { DeleteButton } from '../common/DeleteButton'
import { IconPlus } from '../common/KindIcons'

type Option = LabeledOption | PriorityOption

const optionId = (option: Option) => String('id' in option ? option.id : option.value)

/**
 * The labels of a property. Its options are fixed: one can only rename them.
 */
export function OptionTable<T extends Option>({
  title,
  options,
  onChange,
  disabled,
}: {
  title: string
  options: T[]
  onChange: (next: T[]) => void
  disabled: boolean
}) {
  return (
    <div className="project-config-list entity-config-table-wrap">
      <div className="project-config-list-head">
        <strong>{title}</strong>
      </div>
      <table className="entity-config-table">
        <thead>
          <tr>
            <th>{tr('Logical name')}</th>
            <th>{tr('Label')}</th>
          </tr>
        </thead>
        <tbody>
          {options.map((option) => (
            <tr key={optionId(option)}>
              <td>
                <code className="project-config-id">{optionId(option)}</code>
              </td>
              <td>
                <input
                  value={optionLabel(option, optionId(option))}
                  disabled={disabled}
                  aria-label={`${title} ${tr('Label')}`}
                  onChange={(e) => {
                    // The user's own word: the same in both languages.
                    const label = e.target.value
                    onChange(
                      options.map((o) =>
                        o === option ? { ...o, label_en: label, label_it: label } : o,
                      ),
                    )
                  }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ArtifactTagTable({
  title,
  rows,
  onChange,
  disabled,
}: {
  title: string
  rows: ArtifactTagEdit[]
  onChange: (next: ArtifactTagEdit[]) => void
  disabled?: boolean
}) {
  return (
    <div className="project-config-list entity-config-table-wrap">
      <div className="project-config-list-head">
        <strong>{title}</strong>
        <button
          type="button"
          className="ghost add-action"
          disabled={disabled}
          onClick={() => onChange([...rows, { origin: null, label: '' }])}
        >
          <IconPlus className="kind-icon" />
          {tr('Add tag')}
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="muted small">{tr('No tags yet.')}</p>
      ) : (
        <ul className="artifact-tag-grid">
          {rows.map((row, index) => (
            <li
              key={`${row.origin ?? 'new'}-${index}`}
              className="artifact-tag-cell"
            >
              <input
                value={row.label}
                disabled={disabled}
                aria-label={`${title} ${index + 1}`}
                placeholder={tr('Tag')}
                onChange={(e) => {
                  const label = e.target.value
                  onChange(
                    rows.map((r, i) =>
                      i === index ? { ...r, label } : r,
                    ),
                  )
                }}
              />
              <DeleteButton
                disabled={disabled}
                onClick={() =>
                  onChange(rows.filter((_, i) => i !== index))
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
