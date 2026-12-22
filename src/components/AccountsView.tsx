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

/** Beyond these, a “+N” label opens the account. */
const MAX_PROJECT_LABELS = 5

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
        <ul className="prj-rows acc-rows">
          {tree.map((account) => (
            <li
              key={account.id}
              className="prj-row"
              style={{ ['--c']: account.color } as CSSProperties}
            >
              <button
                type="button"
                className="acc-row-open"
                onClick={() => onOpen(account.id)}
              >
                <span className="prj-row-icon acc-row-icon">
                  <IconAccount className="kind-icon" />
                </span>
                <span className="prj-row-name">{account.name}</span>
              </button>
              <span className="acc-row-projects">
                {account.projects.slice(0, MAX_PROJECT_LABELS).map((project) => (
                  <button
                    key={project.id}
                    type="button"
                    className="prj-row-account"
                    onClick={() => (onOpenProject ?? (() => onOpen(account.id)))(project.id)}
                  >
                    {project.name}
                  </button>
                ))}
                {account.projects.length > MAX_PROJECT_LABELS ? (
                  <button
                    type="button"
                    className="prj-row-account"
                    title={account.projects
                      .slice(MAX_PROJECT_LABELS)
                      .map((project) => project.name)
                      .join(', ')}
                    aria-label={`${account.projects.length - MAX_PROJECT_LABELS} more projects in ${account.name}`}
                    onClick={() => onOpen(account.id)}
                  >
                    +{account.projects.length - MAX_PROJECT_LABELS}
                  </button>
                ) : null}
              </span>
              <span className="prj-row-stat muted small">
                {account.projects.length}{' '}
                {account.projects.length === 1 ? 'project' : 'projects'}
              </span>
              {showTimeTrackingUi ? (
                <span className="prj-row-stat prj-row-time muted small">
                  <IconTimeline className="kind-icon" />
                  {formatTrackedDuration(sumTrackedMsForAccount(account.id))}
                </span>
              ) : null}
              <AccountColorPicker
                value={account.color}
                label={`${account.name} color`}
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
