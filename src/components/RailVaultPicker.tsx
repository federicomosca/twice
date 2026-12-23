import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconWorkspace } from './KindIcons'

type Props = {
  vaults: { id: string; name: string }[]
  activeId?: string
  busy?: boolean
  label: string
  createLabel: string
  onSwitch?: (id: string) => void
  onCreate?: () => void
}

/** Vault picker of the narrow sidebar: an icon button, the list at its side. */
export function RailVaultPicker({
  vaults,
  activeId,
  busy = false,
  label,
  createLabel,
  onSwitch,
  onCreate,
}: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<{ top: number; left: number } | null>(null)
  const active = vaults.find((v) => v.id === activeId)?.name ?? ''

  useEffect(() => {
    if (!at) return
    const close = () => setAt(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      close()
      button.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
    }
  }, [at])

  // The sidebar clips its content, so the list is placed on the page.
  const toggle = () => {
    const box = button.current?.getBoundingClientRect()
    setAt(at || !box ? null : { top: box.top, left: box.right + 12 })
  }

  const choose = (run?: () => void) => {
    setAt(null)
    run?.()
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="side-icon-btn sidebar-vault-rail"
        onClick={toggle}
        disabled={busy}
        title={`${label} (${active})`}
        aria-label={`${label}, ${active}`}
        aria-haspopup="menu"
        aria-expanded={at != null}
      >
        <IconWorkspace className="kind-icon" />
      </button>
      {at
        ? createPortal(
            <>
              <div
                className="vault-menu-backdrop"
                role="presentation"
                onClick={() => setAt(null)}
              />
              <div className="vault-menu" role="menu" aria-label={label} style={at}>
                {vaults.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={v.id === activeId}
                    autoFocus={v.id === activeId}
                    onClick={() =>
                      choose(v.id === activeId ? undefined : () => onSwitch?.(v.id))
                    }
                  >
                    <span className="vault-menu-name">{v.name}</span>
                    {v.id === activeId ? <span aria-hidden>✓</span> : null}
                  </button>
                ))}
                <button type="button" role="menuitem" onClick={() => choose(onCreate)}>
                  {createLabel}
                </button>
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  )
}
