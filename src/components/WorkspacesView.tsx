import { useEffect, useState } from 'react'
import { isActiveVaultEncrypted, isWorkspaceEncrypted } from '../db/client'
import { isDesktopApp } from '../db/desktopStore'
import type { WorkspaceMeta } from '../lib/workspaces'
import type { WorkspaceMode } from '../lib/workspaceModePref'
import { useI18n } from '../hooks/useI18n'
import { IconPlus, IconRename, IconTrash, IconWorkspace } from './KindIcons'
import { PaneBackNav } from './PaneBackNav'
import { VaultEncryptSection } from './VaultEncryptSection'

type Props = {
  workspaces: WorkspaceMeta[]
  activeId: string
  busy?: boolean
  /** single (default) hides create/switch; multi shows full vault list. */
  workspaceMode?: WorkspaceMode
  onBack: () => void
  backLabel?: string
  onSwitch: (id: string) => void
  onCreate: () => void
  onRename: (id: string) => void
  onDelete: (id: string) => void
  onOpenImportExport?: () => void
  /** Called after encrypt on/off so Settings / shell can refresh if needed. */
  onEncryptionChange?: (encrypted: boolean) => void
}

/**
 * Dedicated Workspaces page — switch / create / rename / delete vaults,
 * plus Encrypt data for the active workspace. Export/Import lives in
 * Workspace settings (also linked from this page when provided).
 */
export function WorkspacesView({
  workspaces,
  activeId,
  busy = false,
  workspaceMode = 'single',
  onBack,
  backLabel = 'Home',
  onSwitch,
  onCreate,
  onRename,
  onDelete,
  onOpenImportExport,
  onEncryptionChange,
}: Props) {
  const { t } = useI18n()
  const multi = workspaceMode === 'multi'
  const active =
    workspaces.find((w) => w.id === activeId) ?? workspaces[0] ?? null
  const listed = multi ? workspaces : active ? [active] : []
  const canDelete = multi && workspaces.length > 1
  const desktop = isDesktopApp()

  const [encrypted, setEncrypted] = useState(() => isActiveVaultEncrypted())

  useEffect(() => {
    setEncrypted(isActiveVaultEncrypted())
  }, [activeId])

  return (
    <div className="pane workspaces-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={t('nav.workspaces')}
            kindIcon={<IconWorkspace className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <h1>{t('nav.workspaces')}</h1>
        </div>
        {multi ? (
          <div className="pane-actions">
            <button
              type="button"
              className="add-action"
              disabled={busy}
              onClick={onCreate}
            >
              <IconPlus className="kind-icon" />
              {t('workspaces.new')}
            </button>
          </div>
        ) : null}
      </header>

      <p className="muted small workspaces-lead">
        {multi ? (
          <>
            Each vault is a separate local store
            {desktop ? ' on this computer' : ' in this browser'}. Switch below, or
            create another for a clean vault. Delete asks you to type the name
            {encrypted ? ' and the encryption password' : ''}. Export / Import
            moves the active vault as a <code>.b64</code> dump
            {onOpenImportExport ? (
              <>
                {' '}
                (
                <button
                  type="button"
                  className="linkish"
                  onClick={onOpenImportExport}
                >
                  {t('nav.importExport')}
                </button>
                ).
              </>
            ) : (
              ` (${t('workspaces.settings')}).`
            )}
          </>
        ) : (
          <>
            {t('workspaces.singleHint')} Export / Import moves this vault as a{' '}
            <code>.b64</code> dump
            {onOpenImportExport ? (
              <>
                {' '}
                (
                <button
                  type="button"
                  className="linkish"
                  onClick={onOpenImportExport}
                >
                  {t('nav.importExport')}
                </button>
                ).
              </>
            ) : (
              ` (${t('workspaces.settings')}).`
            )}
          </>
        )}
      </p>

      <p className="workspaces-active muted small">
        {t('workspaces.active')}:{' '}
        <strong>{active?.name ?? t('nav.workspace')}</strong>
      </p>

      <section
        className="workspaces-list-section"
        aria-labelledby="workspaces-list-title"
      >
        <h2 id="workspaces-list-title">{t('workspaces.vaults')}</h2>
        <div
          className="workspaces-page-list"
          role="listbox"
          aria-label={t('nav.workspaces')}
        >
          {listed.map((w) => {
            const selected = w.id === activeId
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
                    if (!selected) onSwitch(w.id)
                  }}
                >
                  <span className="workspace-switcher-item-name">{w.name}</span>
                  {vaultEncrypted ? (
                    <span
                      className="workspace-encrypted-badge muted small"
                      title="Encrypted at rest"
                    >
                      Encrypted
                    </span>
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
                    title={`Rename “${w.name}”`}
                    aria-label={`Rename vault ${w.name}`}
                    disabled={busy}
                    onClick={() => onRename(w.id)}
                  >
                    <IconRename className="kind-icon" />
                  </button>
                  {multi ? (
                    <button
                      type="button"
                      className="ghost danger icon-action workspace-switcher-action"
                      title={
                        canDelete
                          ? `Delete “${w.name}”`
                          : 'Cannot delete the last vault'
                      }
                      aria-label={
                        canDelete
                          ? `Delete vault ${w.name}`
                          : 'Cannot delete the last vault'
                      }
                      disabled={busy || !canDelete}
                      onClick={() => {
                        if (!canDelete) return
                        onDelete(w.id)
                      }}
                    >
                      <IconTrash className="kind-icon" />
                    </button>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section
        className="moc-section workspaces-encrypt-section"
        aria-labelledby="vault-encrypt-title"
      >
        <VaultEncryptSection
          workspaceName={active?.name ?? ''}
          busy={busy}
          onEncryptionChange={(on) => {
            setEncrypted(on)
            onEncryptionChange?.(on)
          }}
        />
      </section>
    </div>
  )
}
