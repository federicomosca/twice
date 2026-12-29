import { duplicateOfLink, resourceOwnerLabel } from '../../db/resources'
import { tr } from '../../lib/i18n/tr'

/** Under a link already present in the project: where, and a way to drop the copy. */
export function DuplicateLink({ linkId, onUseThat }: { linkId: string; onUseThat: () => void }) {
  const other = duplicateOfLink(linkId)
  if (!other) return null
  return (
    <p className="duplicate-link">
      {tr('Already in this project, on {0}.', resourceOwnerLabel(other))}
      <button type="button" className="ghost" onClick={onUseThat}>{tr('Use that one')}</button>
    </p>
  )
}
