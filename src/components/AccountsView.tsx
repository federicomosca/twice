import { useEffect, useId, useRef, useState } from 'react'
import type { TreeAccount } from '../db/types'
import { ACCOUNT_COLORS } from '../db/types'
import { formatTrackedDuration, sumTrackedMsForAccount } from '../db/timeAndActivity'
import { IconAccount, IconPlus, IconClock, IconProject } from './KindIcons'
import { PaneBackNav } from './PaneBackNav'
import { tr } from '../lib/i18n/tr'

type ListProps = {
  tree: TreeAccount[]
  onBack: () => void
  backLabel?: string
  onOpen: (accountId: string) => void
  onCreate: () => void
  onColorChange: (accountId: string, color: string) => void
  showTimeTrackingUi?: boolean
}

const projectCount = (n: number) => `${n} ${n === 1 ? 'project' : 'projects'}`

export function AccountsListView({
  tree,
  onBack,
  backLabel = 'Home',
  onOpen,
  onCreate,
  onColorChange,
  showTimeTrackingUi = true,
}: ListProps) {
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Accounts')}
            kindIcon={<IconAccount className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <h1>{tr('Accounts')}</h1>
        </div>
        <div className="pane-actions">
          <button type="button" className="add-action" onClick={onCreate}>
            <IconPlus className="kind-icon" />{tr('Account')}</button>
        </div>
      </header>

      {tree.length === 0 ? (
        <p className="empty-hint">{tr('No accounts yet. Create one to get started.')}</p>
      ) : (
        <ul className="list-rows">
          {tree.map((account) => (
            <li key={account.id} className="list-row">
              <button
                type="button"
                className="list-row-open"
                onClick={() => onOpen(account.id)}
              >
                <IconAccount className="kind-icon" />
                <span className="list-row-name">{account.name}</span>
              </button>
              <span
                className="list-row-count muted small"
                role="img"
                title={projectCount(account.projects.length)}
                aria-label={projectCount(account.projects.length)}
              >
                {account.projects.length}
                <IconProject className="kind-icon" />
              </span>
              {showTimeTrackingUi ? (
                <span className="list-row-time muted small">
                  {formatTrackedDuration(sumTrackedMsForAccount(account.id))}
                  <IconClock className="kind-icon" />
                </span>
              ) : null}
              <AccountColorPicker
                value={account.color}
                label={tr('{0} color', account.name)}
                onChange={(color) => onColorChange(account.id, color)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Same UI as the old SAL tile color control: round swatch → palette popover. */
function AccountColorPicker({
  value,
  label,
  onChange,
}: {
  value: string
  label: string
  onChange: (color: string) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="sal-color-picker account-color-picker" ref={rootRef}>
      <button
        type="button"
        className="sal-color-swatch-btn"
        title={tr('Account color')}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        style={{ background: value }}
      />
      {open ? (
        <div
          id={menuId}
          className="sal-color-menu"
          role="listbox"
          aria-label={label}
        >
          {ACCOUNT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`sal-color-option ${c === value ? 'on' : ''}`}
              style={{ background: c }}
              aria-label={c}
              aria-selected={c === value}
              onClick={(e) => {
                e.stopPropagation()
                onChange(c)
                setOpen(false)
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}
