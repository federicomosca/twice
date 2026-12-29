import { useApp } from '../../app/AppContext'
import { openExternalUrl, revealInFolder } from '../../db/desktopStore'
import {
  addEntityLink,
  deleteEntityLink,
  listEntityLinks,
  updateEntityLink,
} from '../../db/links'
import type { EntityLinkKind, EntityLinkOwnerKind } from '../../db/types'
import { isDesktopApp } from '../../lib/desktop'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import { DeleteButton } from '../common/DeleteButton'
import { DuplicateLink } from '../common/DuplicateLink'
import { IconPlus } from '../common/KindIcons'

/** Make typed URLs safe for target=_blank navigation. */
export function linkHref(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

type Props = {
  owner: { kind: EntityLinkOwnerKind; id: string }
  /** `url` web addresses, `path` folders and files of this PC. */
  kind: EntityLinkKind
}

/** The links of a project, a Topic or an Item, to edit and open. */
export function EntityLinksSection({ owner, kinds }: Pick<Props, 'owner'> & { kinds: EntityLinkKind[] }) {
  if (kinds.length === 0) return null
  return (
    <div className="entity-links-section">
      {kinds.map((kind) => (
        <LinkRows key={kind} owner={owner} kind={kind} />
      ))}
    </div>
  )
}

function LinkRows({ owner, kind }: Props) {
  const { refresh, flash } = useApp()
  const rows = listEntityLinks(owner.kind, owner.id, kind)
  const label = kind === 'url' ? tr('URLs') : tr('Local Paths')

  const update = (id: string, patch: { title?: string; value?: string }) => {
    updateEntityLink(id, patch)
    refresh()
  }
  const remove = (id: string) => {
    deleteEntityLink(id)
    refresh()
  }
  const open = async (value: string) => {
    try {
      if (kind === 'url') {
        await openExternalUrl(linkHref(value))
      } else if (isDesktopApp()) {
        await revealInFolder(value.trim())
      } else {
        await navigator.clipboard.writeText(value.trim())
        flash(tr('Path copied (open in Explorer from desktop app)'))
      }
    } catch (err) {
      flash(errorDetail(err))
    }
  }

  return (
    <section className="entity-links-block" aria-label={label}>
      <div className="section-head entity-links-head">
        <h2 className="entity-links-title">{label}</h2>
        <button
          type="button"
          className="add-action"
          onClick={() => {
            addEntityLink(owner.kind, owner.id, kind, '')
            refresh()
          }}
        >
          <IconPlus className="kind-icon" />{tr('Add')}</button>
      </div>

      {rows.length === 0 ? (
        <p className="empty-hint entity-links-empty">
          {kind === 'url' ? tr('No URLs yet.') : tr('No local paths yet.')}
        </p>
      ) : (
        <ul className="entity-links-list">
          {rows.map((row) => (
            <li key={row.id} className="entity-link-row">
              <input
                type="text"
                className="entity-link-title"
                value={row.title}
                placeholder={tr('Name')}
                aria-label={tr('{0} name', label)}
                onChange={(e) => update(row.id, { title: e.target.value })}
              />
              <input
                type={kind === 'url' ? 'url' : 'text'}
                value={row.value}
                placeholder={kind === 'url' ? 'https://…' : tr('C:\\Users\\…\\folder')}
                aria-label={row.title.trim() || label}
                onChange={(e) => update(row.id, { value: e.target.value })}
              />
              {row.value.trim() ? (
                <button
                  type="button"
                  className="repo-open-link entity-link-open"
                  title={kind === 'path' ? tr('Open in File Explorer') : row.title.trim() || tr('Open URL')}
                  onClick={() => void open(row.value)}
                >{tr('Open')}</button>
              ) : null}
              <DeleteButton title={tr('Remove')} onClick={() => remove(row.id)} />
              <DuplicateLink linkId={row.id} onUseThat={() => remove(row.id)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
