/** The three ways an Item relates to another, and how they are shown. */
import type { ItemRelationMode } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { IconBlocks, IconChevronDown, IconDependsOn, IconRelated } from '../common/KindIcons'
import { PopupMenu } from '../common/PopupMenu'

export const MODES: ItemRelationMode[] = ['related', 'depends_on', 'blocks']

const LABELS = { related: 'Related to', depends_on: 'Depends on', blocks: 'Blocks' }
const ICONS = { related: IconRelated, depends_on: IconDependsOn, blocks: IconBlocks }

export const modeLabel = (mode: ItemRelationMode) => tr(LABELS[mode])

function ModeIcon({ mode }: { mode: ItemRelationMode }) {
  const Icon = ICONS[mode]
  return <Icon className="kind-icon" />
}

type Props = {
  mode: ItemRelationMode
  /** Title of the related Item, for screen readers. */
  other: string
  onPick: (mode: ItemRelationMode) => void
}

/** The mode as an icon; a click lists the three, so the row moves only once. */
export function RelationModeMenu({ mode, other, onPick }: Props) {
  const label = tr('Relation with {0}', other)
  return (
    <PopupMenu
      label={label}
      buttonLabel={`${label}: ${modeLabel(mode)}`}
      button={
        <>
          <ModeIcon mode={mode} />
          <IconChevronDown className="kind-icon relation-caret" />
        </>
      }
      buttonClass="ghost icon-action relation-mode"
      title={modeLabel(mode)}
      menuClass="relation-menu"
    >
      {MODES.map((m) => (
        <button
          key={m}
          type="button"
          role="menuitemradio"
          aria-checked={m === mode}
          onClick={() => {
            if (m !== mode) onPick(m)
          }}
        >
          <ModeIcon mode={m} />
          <span className="popup-menu-name one-line">{modeLabel(m)}</span>
          <span aria-hidden>{m === mode ? '✓' : ''}</span>
        </button>
      ))}
    </PopupMenu>
  )
}
