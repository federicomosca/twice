import { useEffect, useRef, useState } from 'react'
import { tr } from '../lib/i18n/tr'
import { Dialog } from './Dialog'

type AccountOption = { id: string; name: string }
type ProjectOption = { id: string; name: string }
type TemaOption = { id: string; title: string; projectId: string }

export type CreateParent = {
  accountId?: string
  projectId?: string
  temaId?: string | null
  /** False when the “Related to” box was unticked. */
  related?: boolean
}

type Props = {
  title: string
  label: string
  placeholder?: string
  confirmLabel?: string
  /** Prefill (e.g. note title = creation timestamp). */
  initialValue?: string
  /** When true, empty input still submits initialValue/placeholder default. */
  allowEmptyUseInitial?: boolean
  /** Optional account picker (new project). Account is optional — empty = none. */
  accountOptions?: AccountOption[]
  initialAccountId?: string
  projectOptions?: ProjectOption[]
  temaOptions?: TemaOption[]
  initialProjectId?: string
  initialTemaId?: string | null
  pickProject?: boolean
  pickTema?: boolean
  /** Offers to relate the new Item to this one (ticked). */
  relatedTitle?: string
  onConfirm: (value: string, parent?: CreateParent) => void
  onCancel: () => void
}

export function CreateDialog({
  title,
  label,
  placeholder,
  confirmLabel = tr('Create'),
  initialValue = '',
  allowEmptyUseInitial = false,
  accountOptions,
  initialAccountId = '',
  projectOptions,
  temaOptions,
  initialProjectId = '',
  initialTemaId = null,
  pickProject = false,
  pickTema = false,
  relatedTitle,
  onConfirm,
  onCancel,
}: Props) {
  const [value, setValue] = useState(initialValue)
  const [accountId, setAccountId] = useState(initialAccountId)
  const [projectId, setProjectId] = useState(initialProjectId)
  const [temaId, setTemaId] = useState(initialTemaId ?? '')
  const [related, setRelated] = useState(true)
  const inputRef = useRef<HTMLInputElement>(null)
  const showAccount = accountOptions != null
  const temiForProject = (temaOptions ?? []).filter(
    (t) => t.projectId === projectId,
  )

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const name = value.trim() || (allowEmptyUseInitial ? initialValue.trim() : '')
  const canSubmit = Boolean(name) && (!pickProject || Boolean(projectId))

  const submit = () => {
    if (!canSubmit) return
    onConfirm(name, {
      accountId: showAccount ? accountId || undefined : undefined,
      projectId: pickProject || pickTema ? projectId || undefined : undefined,
      temaId: pickTema ? (temaId ? temaId : null) : undefined,
      related: relatedTitle != null ? related : undefined,
    })
  }

  return (
    <Dialog
      title={title}
      onClose={onCancel}
      onSubmit={submit}
      actions={
        <>
          <button type="button" className="ghost" onClick={onCancel}>{tr('Cancel')}</button>
          <button type="submit" disabled={!canSubmit}>
            {confirmLabel}
          </button>
        </>
      }
    >
      {showAccount ? (
        <label>
          <span>{tr('Account (optional)')}</span>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            <option value="">{tr('— None —')}</option>
            {accountOptions!.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {pickProject ? (
        <label>
          <span>{tr('Project')}</span>
          <select
            value={projectId}
            aria-label={tr('Project')}
            onChange={(e) => {
              setProjectId(e.target.value)
              setTemaId('')
            }}
          >
            <option value="">{tr('— Select project —')}</option>
            {(projectOptions ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {pickTema ? (
        <label>
          <span>{tr('Topic')}</span>
          <select
            value={temaId}
            aria-label={tr('Topic')}
            disabled={!projectId}
            onChange={(e) => setTemaId(e.target.value)}
          >
            <option value="">{tr('— Quick Item —')}</option>
            {temiForProject.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label>
        <span>{label}</span>
        <input
          ref={inputRef}
          value={value}
          placeholder={placeholder}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      {relatedTitle != null ? (
        <label className="check">
          <input
            type="checkbox"
            checked={related}
            onChange={(e) => setRelated(e.target.checked)}
          />
          <span>{tr('Related to “')}{relatedTitle}”</span>
        </label>
      ) : null}
    </Dialog>
  )
}
