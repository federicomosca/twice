import { useEffect, useRef, useState } from 'react'
import {
  exportVaultFileContent,
  isWorkspaceEncrypted,
  loadDatabaseFromImportText,
  openDatabase,
  type OpenDatabaseResult,
  startFirstVault,
  switchDatabaseWorkspace,
  unlockVaultWithPassword,
  verifyWorkspacePassword,
  wipeWorkspaceVault,
} from '../db/client'
import { stopDashboard } from '../db/dashboard'
import type { NavSelection } from '../db/types'
import { updateWorkspaceEntityConfig } from '../db/vaultConfig'
import { resolveRunningAppVersion } from '../lib/changelogNotes'
import { appendCrashLog } from '../lib/crashLog'
import { isDesktopApp } from '../lib/desktop'
import { errorDetail } from '../lib/errors'
import { tr } from '../lib/i18n/tr'
import { pickFiles } from '../lib/pickFiles'
import { saveFile } from '../lib/saveFile'
import { startPage } from '../lib/startPage'
import { looksLikeEncryptedVault } from '../lib/vaultCrypto'
import { saveLastSeenWhatsNewVersion } from '../lib/whatsNewPrefs'
import type { WorkspaceEntityConfig } from '../lib/workspaceEntityConfig'
import {
  createWorkspace,
  deleteWorkspace,
  getActiveWorkspace,
  listWorkspaces,
  loadWorkspaceRegistry,
  renameWorkspace,
  saveWorkspaceRegistry,
  setActiveWorkspaceId,
  type WorkspaceMeta,
} from '../lib/workspaces'

type VaultState =
  | { status: 'opening' }
  | { status: 'failed'; error: unknown }
  /** Encrypted: its password is needed. */
  | { status: 'locked' }
  /** First launch: nothing is saved until the user starts. */
  | { status: 'welcome' }
  /** `session` changes at each opening: whatever is on screen starts again. */
  | { status: 'open'; session: number; page: NavSelection }

export type VaultDialog =
  | { type: 'create' }
  | { type: 'rename'; vault: WorkspaceMeta }
  | { type: 'delete'; vault: WorkspaceMeta; encrypted: boolean }
  | { type: 'importExport' }
  | { type: 'importPassword'; text: string }

export type Vault = ReturnType<typeof useVault>

const VAULT_SETTINGS: NavSelection = { kind: 'workspace-settings' }

const readRegistry = () => ({ all: listWorkspaces(), active: getActiveWorkspace() })

/**
 * Update the vault registry, then open the vault id it returns. If the open
 * vault cannot be saved or the other one cannot be opened, the registry goes
 * back to match the vault that is still open.
 */
async function switchVault(updateRegistry: () => string): Promise<OpenDatabaseResult> {
  const before = loadWorkspaceRegistry()
  try {
    return await switchDatabaseWorkspace(updateRegistry(), { welcomeIfEmpty: false })
  } catch (err) {
    saveWorkspaceRegistry(before)
    throw err
  }
}

/** The open vault, the others, and all that can be done with them. */
export function useVault(flash: (message: string, path?: string) => void) {
  const [state, setState] = useState<VaultState>({ status: 'opening' })
  const [registry, setRegistry] = useState(readRegistry)
  const [dialog, setDialog] = useState<VaultDialog | null>(null)
  /** What went wrong in the open dialog (or while unlocking). */
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const session = useRef(0)
  /** A vault created to import into it, with the settings chosen for it. */
  const importInto = useRef<{ settings: WorkspaceEntityConfig | null } | null>(null)

  const showDialog = (next: VaultDialog | null) => {
    setDialogError(null)
    setDialog(next)
  }

  /** Show the vault just opened, from `page`. */
  const show = (page = startPage()) => {
    setRegistry(readRegistry())
    showDialog(null)
    session.current += 1
    setState({ status: 'open', session: session.current, page })
  }

  const showOrAskPassword = (result: OpenDatabaseResult, page?: NavSelection) => {
    if (!result.locked) return show(page)
    setRegistry(readRegistry())
    showDialog(null)
    setState({ status: 'locked' })
  }

  const flashFailure = (detail: string) => {
    flash(detail)
    void appendCrashLog('ERROR', `Vault: ${detail}`)
    // The change may have been made in part.
    setRegistry(readRegistry())
  }

  /** One operation at a time. */
  const run = async (work: () => Promise<void>, onFailure = flashFailure) => {
    if (busy) return
    setBusy(true)
    setDialogError(null)
    try {
      await work()
    } catch (err) {
      onFailure(errorDetail(err))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const result = await openDatabase()
        if (cancelled) return
        if (!result.firstLaunch) return showOrAskPassword(result)
        setState({ status: 'welcome' })
        // There is no “What’s new” on a first launch.
        saveLastSeenWhatsNewVersion(await resolveRunningAppVersion())
      } catch (error) {
        if (cancelled) return
        setState({ status: 'failed', error })
        void appendCrashLog('ERROR', `openDatabase failed: ${errorDetail(error)}`)
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const showImported = (name: string, encrypted: boolean) => {
    const target = importInto.current
    importInto.current = null
    if (target?.settings) updateWorkspaceEntityConfig(target.settings)
    show(target ? VAULT_SETTINGS : { kind: 'schematic' })
    flash(
      [
        isDesktopApp()
          ? tr('Imported {0} into AppData', name)
          : tr('Imported {0} (this browser only)', name),
        ...(encrypted ? [tr('encrypted')] : []),
      ].join(' · '),
    )
  }

  const chooseImportFile = () =>
    pickFiles(
      ([file]) =>
        void run(async () => {
          const text = await file.text()
          if (looksLikeEncryptedVault(text)) return showDialog({ type: 'importPassword', text })
          const { encrypted } = await loadDatabaseFromImportText(text)
          showImported(file.name, encrypted)
        }),
      { accept: '.b64,.json,text/plain,application/json' },
    )

  return {
    state,
    vaults: registry.all,
    active: registry.active,
    busy,
    dialog,
    dialogError,
    showDialog,

    unlock: (password: string) =>
      run(async () => {
        await unlockVaultWithPassword(password)
        show()
        flash(tr('Vault unlocked'))
      }, setDialogError),

    /** From the welcome page. */
    start: (withSampleData: boolean) => {
      startFirstVault(withSampleData)
      show(withSampleData ? undefined : { kind: 'new-project' })
    },

    /** `page` is where to stay, if it makes sense in the other vault. */
    switchTo: (id: string, page?: NavSelection) =>
      run(async () => {
        if (id === registry.active.id) return
        const result = await switchVault(() => setActiveWorkspaceId(id).activeId)
        showOrAskPassword(result, page)
        if (!result.locked) flash(tr('Switched to {0}', getActiveWorkspace().name))
      }),

    /** `settings` are copied from another vault. */
    create: (name: string, settings: WorkspaceEntityConfig | null, thenImport = false) =>
      run(async () => {
        setDialog(null)
        await switchVault(() => createWorkspace(name).id)
        if (settings) updateWorkspaceEntityConfig(settings)
        show(VAULT_SETTINGS)
        const created = getActiveWorkspace().name
        if (!thenImport) return flash(tr('Created vault “{0}”', created))
        flash(tr('Created vault “{0}” — pick a dump to import', created))
        importInto.current = { settings }
        chooseImportFile()
      }),

    rename: (id: string, name: string) =>
      run(async () => {
        setDialog(null)
        const renamed = renameWorkspace(id, name)
        setRegistry(readRegistry())
        flash(tr('Renamed vault to “{0}”', renamed.name))
      }),

    askDelete: (vault: WorkspaceMeta) => {
      if (registry.all.length <= 1) {
        return flash(tr('Create another vault before deleting this one'))
      }
      showDialog({ type: 'delete', vault, encrypted: isWorkspaceEncrypted(vault.id) })
    },

    /** `password` is checked when the vault is encrypted. */
    remove: (vault: WorkspaceMeta, encrypted: boolean, password: string | null) =>
      run(async () => {
        if (encrypted) {
          if (!password) return setDialogError(tr('Encryption password is required'))
          if (!(await verifyWorkspacePassword(vault.id, password))) {
            return setDialogError(tr('Wrong password'))
          }
        }
        setDialog(null)
        if (vault.id === registry.active.id) {
          // The next vault opens before this one is erased.
          const next = await switchVault(() => deleteWorkspace(vault.id).nextActiveId)
          await wipeWorkspaceVault(vault.id)
          showOrAskPassword(next, VAULT_SETTINGS)
        } else {
          deleteWorkspace(vault.id)
          await wipeWorkspaceVault(vault.id)
          setRegistry(readRegistry())
        }
        // Its page would stay in the shared folder forever.
        flash(
          (await stopDashboard(vault.id))
            ? tr('Deleted vault “{0}”', vault.name)
            : tr('Deleted vault “{0}”, but its team dashboard page could not be removed from the shared folder', vault.name),
        )
      }),

    exportFile: () =>
      run(async () => {
        const { filename, content } = await exportVaultFileContent()
        flash(tr('Exported {0}', filename), await saveFile(filename, content))
      }),

    importFile: () => {
      importInto.current = null
      chooseImportFile()
    },

    /** The password of the encrypted file being imported. */
    importEncrypted: (text: string, password: string) =>
      run(async () => {
        const { encrypted } = await loadDatabaseFromImportText(text, password)
        showImported(tr('encrypted vault'), encrypted)
      }, setDialogError),
  }
}
