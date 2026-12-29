import { useApp } from '../../app/AppContext'
import { isActiveVaultEncrypted, isWorkspaceEncrypted } from '../../db/client'
import { isDesktopApp } from '../../lib/desktop'
import { DeleteButton } from '../common/DeleteButton'
import { IconPlus, IconRename } from '../common/KindIcons'
import { tr } from '../../lib/i18n/tr'
import { usePref } from '../../hooks/usePref'
import { workspaceModePref } from '../../lib/appPrefs'

/**
 * Vaults — the first section of Vault settings: pick the active one, create,
 * rename, delete. Encryption and Export / Import have their own sections.
 */
export function WorkspacesView() {
  const { vault, page } = useApp()
  const { vaults, active, busy } = vault
  const [mode] = usePref(workspaceModePref)
  const multi = mode === 'multi'
  const listed = multi ? vaults : [active]
  const canDelete = multi && vaults.length > 1
  const desktop = isDesktopApp()
  const encrypted = isActiveVaultEncrypted()

  return (
    <>
      {multi ? (
        <div className="workspaces-io-actions workspaces-new">
          <button
            type="button"
            className="add-action"
            disabled={busy}
            onClick={() => vault.showDialog({ type: 'create' })}
          >
            <IconPlus className="kind-icon" />
            {tr('Vault')}
          </button>
        </div>
      ) : null}

      <p className="muted small workspaces-lead">
        {multi ? (
          <>{tr('Each vault is a separate local store')}{desktop ? tr(' under AppData') : tr(' in this browser')}. Switch below, or
            create another for a clean vault. Delete asks you to type the name
            {encrypted ? tr(' and the encryption password') : ''}. Export / Import
            moves the active vault as a <code>.b64</code>{tr(' dump')}{' '}(
                <button
                  type="button"
                  className="linkish"
                  onClick={() => vault.showDialog({ type: 'importExport' })}
                >
                  {tr('Import / Export')}
                </button>
                ).
          </>
        ) : (
          <>
            {tr('Single-vault mode — this vault only. Switch to Multi in Settings to create or switch vaults.')}{tr(' Export / Import moves this vault as a')}{' '}
            <code>.b64</code>{tr(' dump')}{' '}(
                <button
                  type="button"
                  className="linkish"
                  onClick={() => vault.showDialog({ type: 'importExport' })}
                >
                  {tr('Import / Export')}
                </button>
                ).
          </>
        )}
      </p>

      <p className="workspaces-active muted small">
        {tr('Active')}:{' '}
        <strong>{active.name}</strong>
      </p>

      <section
        className="workspaces-list-section"
        aria-labelledby="workspaces-list-title"
      >
        <h2 id="workspaces-list-title">{tr('Vaults')}</h2>
        <div
          className="workspaces-page-list"
          role="listbox"
          aria-label={tr('Vaults')}
        >
          {listed.map((w) => {
            const selected = w.id === active.id
            const vaultEncrypted =
              selected ? encrypted : isWorkspaceEncrypted(w.id)
            return (
              <div
                key={w.id}
                className={`workspace-switcher-row ${selected ? 'active' : ''}`}
                role="option"
                aria-selected={selected}
              >
                <button
                  type="button"
                  className="workspace-switcher-item"
                  disabled={busy || (!multi && selected)}
                  onClick={() => {
                    if (!multi) return
                    if (!selected) void vault.switchTo(w.id, page)
                  }}
                >
                  <span className="workspace-switcher-item-name">{w.name}</span>
                  {vaultEncrypted ? (
                    <span
                      className="workspace-encrypted-badge muted small"
                      title={tr('Encrypted at rest')}
                    >{tr('Encrypted')}</span>
                  ) : null}
                  {selected ? (
                    <span className="workspace-switcher-check" aria-hidden>
                      ✓
                    </span>
                  ) : null}
                </button>
                <div className="workspace-switcher-row-actions">
                  <button
                    type="button"
                    className="ghost icon-action workspace-switcher-action"
                    title={tr('Rename “{0}”', w.name)}
                    aria-label={tr('Rename vault {0}', w.name)}
                    disabled={busy}
                    onClick={() => vault.showDialog({ type: 'rename', vault: w })}
                  >
                    <IconRename className="kind-icon" />
                  </button>
                  {multi ? (
                    <DeleteButton
                      className="workspace-switcher-action"
                      title={
                        canDelete
                          ? tr('Delete “{0}”', w.name)
                          : tr('Cannot delete the last vault')
                      }
                      label={
                        canDelete
                          ? tr('Delete vault {0}', w.name)
                          : tr('Cannot delete the last vault')
                      }
                      disabled={busy || !canDelete}
                      onClick={() => {
                        if (!canDelete) return
                        vault.askDelete(w)
                      }}
                    />
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      </section>

    </>
  )
}
