import { tr } from '../../lib/i18n/tr'
import { optionLabel, type LabeledOption } from '../../lib/vaultEntityConfig'
import { ItemTypeIcon } from '../common/ItemTypeIcon'
import { IconPlus } from '../common/KindIcons'
import { CustomOptionRadios } from './CustomOptionRadios'
import { PropRow } from './PropRow'

type Props = {
  /** The id of the record, for the names of the radios. */
  id: string
  value: string | null
  options: LabeledOption[]
  allowCustom: boolean
  onChange: (type: string | null) => void
}

/** A type named by the user has to be written: the button gives way to the strip. */
const isWritten = ({ value, options, allowCustom }: Props) =>
  allowCustom || (value !== null && !options.some((option) => option.id === value))

/** The type of an Item or a Topic: each click gives the next one, and after the last none. */
export function TypeButton(props: Props) {
  if (isWritten(props)) return null
  const { value, options, onChange } = props
  const at = options.findIndex((option) => option.id === value)
  const next: LabeledOption | undefined = options[at + 1]
  const name = (option?: LabeledOption) => (option ? optionLabel(option, option.id) : tr('none'))
  return (
    <button
      type="button"
      className={`type-button ${value ? '' : 'empty'}`.trim()}
      title={tr('Type: {0}. Click for {1}', name(options[at]), name(next))}
      aria-label={tr('Type: {0}', name(options[at]))}
      onClick={() => onChange(next?.id ?? null)}
    >
      {value ? <ItemTypeIcon type={value} /> : <IconPlus className="kind-icon" />}
      <span className="one-line">{value ? name(options[at]) : tr('type')}</span>
    </button>
  )
}

/** The types in a row, with a field for a name, in the vaults that allow it. */
export function TypeStrip(props: Props) {
  if (!isWritten(props)) return null
  const { id, ...radios } = props
  return (
    <section className="state-strip type-strip">
      <PropRow name={tr('type')} label={tr('Type')}>
        <CustomOptionRadios
          {...radios}
          name={`type-${id}`}
          iconFor={(type) => <ItemTypeIcon type={type} />}
        />
      </PropRow>
    </section>
  )
}
