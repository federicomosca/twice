import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import type { TreeAccount } from '../db/types'
import { ACCOUNT_COLORS } from '../db/types'
import { formatTrackedDuration, sumTrackedMsForAccount } from '../db/timeAndActivity'
import { IconAccount, IconPlus, IconTimeline } from './KindIcons'
import { PaneBackNav } from './PaneBackNav'

type ListProps = {
  tree: TreeAccount[]
  onBack: () => void
  backLabel?: string
  onOpen: (accountId: string) => void
  /** Open one of the account's projects from its chip. */
  onOpenProject?: (projectId: string) => void
  onCreate: () => void
  onColorChange: (accountId: string, color: string) => void
  showTimeTrackingUi?: boolean
}

export function AccountsListView({
  tree,
  onBack,
  backLabel = 'Home',
  onOpen,
  onOpenProject,
  onCreate,
  onColorChange,
  showTimeTrackingUi = true,
}: ListProps) {
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind="Accounts"
            kindIcon={<IconAccount className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <h1>Accounts</h1>
        </div>
        <div className="pane-actions">
          <button type="button" className="add-action" onClick={onCreate}>
            <IconPlus className="kind-icon" />
            Account
          </button>
        </div>
      </header>

      {tree.length === 0 ? (
        <p className="empty-hint">No accounts yet. Create one to get started.</p>
      ) : (
        <div className="acc-list">
          {tree.map((account) => (
            <section
              key={account.id}
              className="acc-card"
              style={{ ['--c']: account.color } as CSSProperties}
            >
              <div className="acc-card-head">
                <button
                  type="button"
                  className="acc-card-open"
                  onClick={() => onOpen(account.id)}
                >
                  <span className="acc-badge">
                    <IconAccount className="kind-icon" />
                  </span>
                  <strong className="acc-name">{account.name}</strong>
                </button>
                <span className="acc-meta muted small">
                  <span>
                    {account.projects.length}{' '}
                    {account.projects.length === 1 ? 'project' : 'projects'}
                  </span>
                  {showTimeTrackingUi ? (
                    <span className="acc-time">
                      <IconTimeline className="kind-icon" />
                      {formatTrackedDuration(sumTrackedMsForAccount(account.id))}
                    </span>
                  ) : null}
                </span>
                <AccountColorPicker
                  value={account.color}
                  label={`${account.name} color`}
                  onChange={(color) => onColorChange(account.id, color)}
                />
              </div>
              {account.projects.length === 0 ? (
                <p className="muted small acc-empty">No projects yet.</p>
              ) : (
                <div className="acc-chips">
                  {account.projects.map((project) => (
                    <button
                      key={project.id}
                      type="button"
                      className="acc-chip"
                      onClick={() => (onOpenProject ?? (() => onOpen(account.id)))(project.id)}
                    >
                      <i aria-hidden />
                      {project.name}
                    </button>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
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
        title="Account color"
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
