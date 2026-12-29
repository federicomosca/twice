import { useEffect, useState } from 'react'
import {
  addEntityLink,
  deleteEntityLink,
  listEntityLinks,
  updateEntityLink,
} from '../db/links'
import type { EntityLink, EntityLinkKind, EntityLinkOwnerKind } from '../db/types'
import { openExternalUrl, revealInFolder } from '../db/desktopStore'
import { isDesktopApp } from '../lib/desktop'
import { DuplicateLink } from './DuplicateLink'
import { IconPlus, IconTrash } from './KindIcons'
import { tr } from '../lib/i18n/tr'
import { errorDetail } from '../lib/errors'

type Props = {
  ownerKind: EntityLinkOwnerKind
  ownerId: string
  /** Bump after external refreshes. */
  tick?: number
  onChanged?: () => void
  /** Optional toast for open-path failures. */
  onFlash?: (message: string) => void
  /** When false, hide the URLs block (default true). */
  showUrls?: boolean
  /** When false, hide the Local paths block (default true). */
  showLocalPaths?: boolean
}

/** Make typed URLs safe for target=_blank navigation. */
export function linkHref(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

async function openLocalPath(
  path: string,
  onFlash?: (message: string) => void,
): Promise<void> {
  const trimmed = path.trim()
  if (!trimmed) return
  if (!isDesktopApp()) {
    try {
      await navigator.clipboard.writeText(trimmed)
      onFlash?.(tr('Path copied (open in Explorer from desktop app)'))
    } catch {
      onFlash?.(trimmed)
    }
    return
  }
  try {
    // Desktop: open folder / reveal file in Windows File Explorer (shell).
    await revealInFolder(trimmed)
  } catch (err) {
    const detail = errorDetail(err)
    onFlash?.(detail || tr('Could not open path in Explorer'))
  }
}

function LinkRows({
  ownerKind,
  ownerId,
  linkKind,
  label,
  placeholder,
  tick,
  onChanged,
  onFlash,
}: {
  ownerKind: EntityLinkOwnerKind
  ownerId: string
  linkKind: EntityLinkKind
  label: string
  placeholder: string
  tick?: number
  onChanged?: () => void
  onFlash?: (message: string) => void
}) {
  const [rows, setRows] = useState<EntityLink[]>([])

  const reload = () => {
    const list = listEntityLinks(ownerKind, ownerId, linkKind)
    setRows(list)
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerKind, ownerId, linkKind, tick])

  const bump = () => {
    reload()
    onChanged?.()
  }

  const addRow = () => {
    addEntityLink(ownerKind, ownerId, linkKind, '')
    bump()
  }

  const onValueChange = (id: string, value: string) => {
    updateEntityLink(id, { value })
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, value } : r)),
    )
    onChanged?.()
  }

  const onTitleChange = (id: string, title: string) => {
    updateEntityLink(id, { title })
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, title } : r)),
    )
    onChanged?.()
  }

  const removeRow = (id: string) => {
    deleteEntityLink(id)
    bump()
  }

  return (
    <section className="entity-links-block" aria-label={label}>
      <div className="section-head entity-links-head">
        <h2 className="entity-links-title">{label}</h2>
        {rows.length >= 1 ? (
          <button
            type="button"
            className="add-action"
            onClick={addRow}
            title={tr('Add {0}', linkKind === 'url' ? tr('URL') : tr('path'))}
          >
            <IconPlus className="kind-icon" />{tr('Add')}</button>
        ) : (
          <button type="button" className="add-action" onClick={addRow}>
            <IconPlus className="kind-icon" />{tr('Add')}</button>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="empty-hint entity-links-empty">
          {linkKind === 'url'
            ? tr('No URLs yet.')
            : tr('No local paths yet.')}
        </p>
      ) : (
        <ul className="entity-links-list">
          {rows.map((row) => {
            const href =
              linkKind === 'url' ? linkHref(row.value) : ''
            return (
              <li key={row.id} className="entity-link-row">
                <input
                  type="text"
                  className="entity-link-title"
                  value={row.title}
                  placeholder={tr('Name')}
                  aria-label={tr('{0} name', label)}
                  onChange={(e) => onTitleChange(row.id, e.target.value)}
                />
                <input
                  type={linkKind === 'url' ? 'url' : 'text'}
                  value={row.value}
                  placeholder={placeholder}
                  aria-label={row.title.trim() || label}
                  onChange={(e) => onValueChange(row.id, e.target.value)}
                />
                {linkKind === 'url' && href ? (
                  <button
                    type="button"
                    className="repo-open-link entity-link-open"
                    title={row.title.trim() || tr('Open URL')}
                    onClick={() => {
                      void openExternalUrl(href).catch((err) => {
                        const detail =
                          errorDetail(err)
                        onFlash?.(detail || tr('Could not open URL'))
                      })
                    }}
                  >{tr('Open')}</button>
                ) : null}
                {linkKind === 'path' && row.value.trim() ? (
                  <button
                    type="button"
                    className="repo-open-link entity-link-open"
                    title={tr('Open in File Explorer')}
                    onClick={() => void openLocalPath(row.value, onFlash)}
                  >{tr('Open')}</button>
                ) : null}
                <button
                  type="button"
                  className="ghost danger icon-action"
                  title={tr('Remove')}
                  aria-label={tr('Remove')}
                  onClick={() => removeRow(row.id)}
                >
                  <IconTrash className="kind-icon" />
                </button>
                <DuplicateLink linkId={row.id} onUseThat={() => removeRow(row.id)} />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** URLs (+ Add) and local paths (open in Explorer) for Project / Tema / Item. */
export function EntityLinksSection({
  ownerKind,
  ownerId,
  tick,
  onChanged,
  onFlash,
  showUrls = true,
  showLocalPaths = true,
}: Props) {
  if (!showUrls && !showLocalPaths) return null
  return (
    <div className="entity-links-section">
      {showUrls ? (
        <LinkRows
          ownerKind={ownerKind}
          ownerId={ownerId}
          linkKind="url"
          label={tr('URLs')}
          placeholder="https://…"
          tick={tick}
          onChanged={onChanged}
          onFlash={onFlash}
        />
      ) : null}
      {showLocalPaths ? (
        <LinkRows
          ownerKind={ownerKind}
          ownerId={ownerId}
          linkKind="path"
          label={tr('Local Paths')}
          placeholder={tr('C:\\\\Users\\\\…\\\\folder')}
          tick={tick}
          onChanged={onChanged}
          onFlash={onFlash}
        />
      ) : null}
    </div>
  )
}
