import { IconBugFix, IconCr, IconEvo } from './KindIcons'

/** The icon of the type of an Item or a Topic; one named by the user has none. */
export function ItemTypeIcon({ type }: { type: string }) {
  const Icon = { bug_fix: IconBugFix, evo: IconEvo, cr: IconCr }[type]
  return Icon ? <Icon className="kind-icon item-type-icon" /> : null
}
