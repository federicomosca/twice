import { useState } from 'react'
import {
  optionLabel,
  type LabeledOption,
  type PriorityOption,
} from '../../lib/vaultEntityConfig'
import type { ArtifactTagEdit } from '../../db/vaultConfig'
import { tr } from '../../lib/i18n/tr'
import { DeleteButton } from '../common/DeleteButton'
import { AddButton } from '../common/AddButton'

type Option = LabeledOption | PriorityOption

const optionId = (option: Option) => String('id' in option ? option.id : option.value)

/** The labels of a property. Its options are fixed; where there is `custom`, one more can be named. */
export function OptionTable<T extends Option>({
  title,
  options,
  onChange,
  custom,
  disabled,
}: {
  title: string
  options: T[]
  onChange: (next: T[]) => void
  custom?: { name: string; onRename: (name: string) => void }
  disabled: boolean
}) {
  // The field being written shows exactly what was typed: a built-in name would be translated.
  const [typing, setTyping] = useState<{ id: string; text: string } | null>(null)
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
                  value={typing?.id === optionId(option) ? typing.text : optionLabel(option)}
                  disabled={disabled}
                  aria-label={`${title} ${tr('Label')}`}
                  onChange={(e) => {
                    // The user's own word: the same in both languages.
                    const label = e.target.value
                    setTyping({ id: optionId(option), text: label })
                    onChange(
                      options.map((o) =>
                        o === option ? { ...o, label_en: label, label_it: label } : o,
                      ),
                    )
                  }}
                  onBlur={() => setTyping(null)}
                />
              </td>
            </tr>
          ))}
          {custom ? (
            <tr className="custom-option">
              <td>
                <code className="project-config-id">custom</code>
              </td>
              <td>
                <input
                  value={custom.name}
                  disabled={disabled}
                  // Not shown: it tells the styles that the field is empty.
                  placeholder=" "
                  aria-label={`${title} custom ${tr('Label')}`}
                  onChange={(e) => custom.onRename(e.target.value)}
                />
              </td>
            </tr>
          ) : null}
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
        <AddButton
          disabled={disabled}
          onClick={() => onChange([...rows, { origin: null, label: '' }])}
        >
          {tr('Add tag')}
        </AddButton>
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
