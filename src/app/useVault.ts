import { useEffect, useRef, useState } from 'react'
import { bringFilesBack } from '../vault/attachments'
import { isVaultEncrypted, verifyVaultPassword } from '../vault/password'
import { addVaultFile, importAsNewVault, importVault, openDatabase, type OpenDatabaseResult, startFirstVault, unlockVaultWithPassword, type VaultFile, wipeVault } from '../vault/openVault'
import { vaultHasRecords } from '../vault/addToVault'
import { exportVault, readVaultFile } from '../vault/vaultFile'
import { stopDashboard } from '../db/dashboard'
import type { NavSelection } from '../db/types'
import { updateVaultEntityConfig } from '../db/vaultConfig'
import { vaultModePref } from '../lib/appPrefs'
import { appendCrashLog } from '../lib/crashLog'
import { isDesktopApp } from '../lib/desktop'
import { errorDetail } from '../lib/errors'
import { tr } from '../lib/i18n/tr'
import { pickFiles } from '../lib/pickFiles'
import { startPage } from '../lib/startPage'
import { looksLikeEncryptedVault } from '../vault/crypto'
import { markNewsSeen } from '../lib/releases'
import type { VaultEntityConfig } from '../lib/vaultEntityConfig'
import {
  createVault,
  deleteVault,
  getActiveVault,
  listVaults,
  loadVaultRegistry,
  renameVault,
  saveVaultRegistry,
  setActiveVaultId,
  type VaultMeta,
} from '../vault/registry'

type VaultState =
  | { status: 'opening' }
  | { status: 'failed'; error: unknown }
  /** Encrypted: its password is needed. */
  | { status: 'locked' }
  /** First launch: nothing is saved until the user starts. */
  | { status: 'welcome' }
  /** `session` changes at each opening: whatever is on screen starts again. */
  | { status: 'open'; session: number; page: NavSelection }

type PickedFile = VaultFile & { name: string }

/** Where an imported file goes. */
export type ImportWhere = { kind: 'new'; name: string } | { kind: 'add' } | { kind: 'replace' }

type VaultDialog =
  | { type: 'create' }
  | { type: 'rename'; vault: VaultMeta }
  | { type: 'delete'; vault: VaultMeta; encrypted: boolean }
  | { type: 'importExport' }
  /** The open vault has records: what to do with them? */
  | { type: 'importWhere'; file: PickedFile }
  | { type: 'importPassword'; file: PickedFile; where: ImportWhere }

export type Vault = ReturnType<typeof useVault>

const VAULT_SETTINGS: NavSelection = { kind: 'vault-settings' }

const readRegistry = () => ({ all: listVaults(), active: getActiveVault() })

/**
 * Update the vault registry, then open the vault id it returns. If the open
 * vault cannot be saved or the other one cannot be opened, the registry goes
 * back to match the vault that is still open.
 */
async function switchVault(updateRegistry: () => string): Promise<OpenDatabaseResult> {
  const before = loadVaultRegistry()
  try {
    return await openDatabase(updateRegistry())
  } catch (err) {
    saveVaultRegistry(before)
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
  const importInto = useRef<{ settings: VaultEntityConfig | null } | null>(null)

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
        markNewsSeen()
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

  const missingDocuments = async (): Promise<string[]> => {
    const missing = await bringFilesBack().catch(() => 0)
    return missing
      ? [tr('{0} document(s) are not here: choose the folder of its backups in Vault settings', missing)]
      : []
  }

  /** What was added. The button of the message shows the backup made before. */
  const addFrom = async (file: PickedFile, password?: string) => {
    const { added, backup } = await addVaultFile(file, password)
    const missing = await missingDocuments()
    show({ kind: 'pickup' })
    const nothing = Object.keys(added).length === 0
    flash(
      [
        nothing
          ? tr('Everything in {0} was already here', file.name)
          : tr('Added {0} project(s), {1} Topic(s), {2} Item(s), {3} note(s)', added.projects ?? 0, added.topics ?? 0, added.items ?? 0, added.notes ?? 0),
        ...(backup ? [tr('backup of before saved')] : []),
        ...missing,
      ].join(' · '),
      backup ?? undefined,
    )
  }

  /** The password is asked for when the file needs one. */
  const importFrom = async (file: PickedFile, where: ImportWhere, password?: string) => {
    if (password === undefined && looksLikeEncryptedVault(file.text)) {
      return showDialog({ type: 'importPassword', file, where })
    }
    if (where.kind === 'add') return addFrom(file, password)
    const { encrypted, backup } =
      where.kind === 'new'
        ? await importAsNewVault(file, where.name, password)
        : await importVault(file, password)
    // With a single vault there would be no way back to the other.
    if (where.kind === 'new') vaultModePref.save('multi')
    const missing = await missingDocuments()
    const target = importInto.current
    importInto.current = null
    if (target?.settings) updateVaultEntityConfig(target.settings)
    show(target ? VAULT_SETTINGS : { kind: 'pickup' })
    flash(
      [
        isDesktopApp()
          ? tr('Imported {0} into AppData', file.name)
          : tr('Imported {0} (this browser only)', file.name),
        ...(encrypted ? [tr('encrypted')] : []),
        ...(backup ? [tr('backup of before saved')] : []),
        ...missing,
      ].join(' · '),
      backup ?? undefined,
    )
  }

  const chooseImportFile = () =>
    pickFiles(
      ([file]) =>
        void run(async () => {
          const picked = { ...(await readVaultFile(file)), name: file.name }
          if (vaultHasRecords()) return showDialog({ type: 'importWhere', file: picked })
          await importFrom(picked, { kind: 'replace' })
        }),
      { accept: '.twice,.b64,.json,text/plain,application/json' },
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
        const result = await switchVault(() => setActiveVaultId(id).activeId)
        showOrAskPassword(result, page)
        if (!result.locked) flash(tr('Switched to {0}', getActiveVault().name))
      }),

    /** `settings` are copied from another vault. */
    create: (name: string, settings: VaultEntityConfig | null, thenImport = false) =>
      run(async () => {
        setDialog(null)
        await switchVault(() => createVault(name).id)
        if (settings) updateVaultEntityConfig(settings)
        show(VAULT_SETTINGS)
        const created = getActiveVault().name
        if (!thenImport) return flash(tr('Created vault “{0}”', created))
        flash(tr('Created vault “{0}” — pick a dump to import', created))
        importInto.current = { settings }
        chooseImportFile()
      }),

    rename: (id: string, name: string) =>
      run(async () => {
        setDialog(null)
        const renamed = renameVault(id, name)
        setRegistry(readRegistry())
        flash(tr('Renamed vault to “{0}”', renamed.name))
      }),

    askDelete: (vault: VaultMeta) => {
      if (registry.all.length <= 1) {
        return flash(tr('Create another vault before deleting this one'))
      }
      showDialog({ type: 'delete', vault, encrypted: isVaultEncrypted(vault.id) })
    },

    /** `password` is checked when the vault is encrypted. */
    remove: (vault: VaultMeta, encrypted: boolean, password: string | null) =>
      run(async () => {
        if (encrypted) {
          if (!password) return setDialogError(tr('Encryption password is required'))
          if (!(await verifyVaultPassword(vault.id, password))) {
            return setDialogError(tr('Wrong password'))
          }
        }
        setDialog(null)
        if (vault.id === registry.active.id) {
          // The next vault opens before this one is erased.
          const next = await switchVault(() => deleteVault(vault.id).nextActiveId)
          await wipeVault(vault.id)
          showOrAskPassword(next, VAULT_SETTINGS)
        } else {
          deleteVault(vault.id)
          await wipeVault(vault.id)
          setRegistry(readRegistry())
        }
        // Its data would stay in the shared folder forever.
        flash(
          (await stopDashboard(vault.id))
            ? tr('Deleted vault “{0}”', vault.name)
            : tr('Deleted vault “{0}”, but its data for the team dashboard could not be removed from the shared folder', vault.name),
        )
      }),

    exportFile: () =>
      run(async () => {
        const { name, path } = await exportVault()
        flash(tr('Exported {0}', name), path)
      }),

    importFile: () => {
      importInto.current = null
      chooseImportFile()
    },

    /** From the dialogs: where the file goes, then its password if it is encrypted. */
    importTo: (file: PickedFile, where: ImportWhere, password?: string) =>
      run(() => importFrom(file, where, password), setDialogError),
  }
}
