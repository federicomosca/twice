import { useApp } from '../../app/AppContext'
import { usePref } from '../../hooks/usePref'
import { vaultModePref } from '../../lib/appPrefs'
import { tr } from '../../lib/i18n/tr'
import { IconVault } from '../common/KindIcons'
import { PopupMenu } from '../common/PopupMenu'

const NEW_VAULT = '__new__'

/** The open vault and the others to switch to, when there can be more than one. */
export function SidebarVault({ rail }: { rail: boolean }) {
  const { vault, page } = useApp()
  const [mode] = usePref(vaultModePref)
  if (mode !== 'multi') return null

  const { vaults, active, busy } = vault
  const label = tr('Switch vault')
  const createLabel = tr('+ Create new vault')
  const pick = (id: string) => {
    if (id === NEW_VAULT) vault.showDialog({ type: 'create' })
    else if (id !== active.id) void vault.switchTo(id, page)
  }

  if (rail) {
    return (
      <PopupMenu
        label={label}
        buttonLabel={`${label}, ${active.name}`}
        button={<IconVault className="kind-icon" />}
        buttonClass="side-icon-btn sidebar-vault-rail"
        title={`${label} (${active.name})`}
        disabled={busy}
        atSide
      >
        {vaults.map((v) => (
          <button
            key={v.id}
            type="button"
            role="menuitemradio"
            aria-checked={v.id === active.id}
            onClick={() => pick(v.id)}
          >
            <span className="popup-menu-name one-line">{v.name}</span>
            {v.id === active.id ? <span aria-hidden>✓</span> : null}
          </button>
        ))}
        <button type="button" role="menuitem" onClick={() => pick(NEW_VAULT)}>
          {createLabel}
        </button>
      </PopupMenu>
    )
  }
  return (
    <label className="sidebar-vault">
      <span className="sidebar-vault-caption">{tr('Vault')}</span>
      <select
        className="sidebar-vault-select"
        // It keeps showing the open vault until the switch.
        value={active.id}
        disabled={busy}
        aria-label={label}
        title={label}
        onChange={(e) => pick(e.target.value)}
      >
        {vaults.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
        <option value={NEW_VAULT}>{createLabel}</option>
      </select>
    </label>
  )
}
