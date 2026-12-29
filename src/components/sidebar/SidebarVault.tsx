import { useApp } from '../../app/AppContext'
import { usePref } from '../../hooks/usePref'
import { workspaceModePref } from '../../lib/appPrefs'
import { tr } from '../../lib/i18n/tr'
import { RailVaultPicker } from './RailVaultPicker'

const NEW_VAULT = '__new__'

/** The open vault and the others to switch to, when there can be more than one. */
export function SidebarVault({ rail }: { rail: boolean }) {
  const { vault, page } = useApp()
  const [mode] = usePref(workspaceModePref)
  if (mode !== 'multi') return null

  const label = tr('Switch vault')
  const createLabel = tr('+ Create new vault')
  const switchTo = (id: string) => void vault.switchTo(id, page)
  const create = () => vault.showDialog({ type: 'create' })

  if (rail) {
    return (
      <RailVaultPicker
        vaults={vault.vaults}
        active={vault.active}
        busy={vault.busy}
        label={label}
        createLabel={createLabel}
        onSwitch={switchTo}
        onCreate={create}
      />
    )
  }
  return (
    <label className="sidebar-vault">
      <span className="sidebar-vault-caption">{tr('Vault')}</span>
      <select
        className="sidebar-vault-select"
        value={vault.active.id}
        disabled={vault.busy}
        aria-label={label}
        title={label}
        onChange={(e) => {
          // Controlled: it keeps showing the open vault until the switch.
          if (e.target.value === NEW_VAULT) create()
          else switchTo(e.target.value)
        }}
      >
        {vault.vaults.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
        <option value={NEW_VAULT}>{createLabel}</option>
      </select>
    </label>
  )
}
