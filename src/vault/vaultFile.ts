/**
 * A vault to keep elsewhere, as one file. On the desktop it is a `.twice`: a tar
 * with the file of the vault first, then its attachments.
 */
import { isDesktopApp } from '../lib/desktop'
import { formatLocalDay } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { saveFile } from '../lib/saveFile'
import { createCryptoFromPassword, encryptPlainDump, looksLikeEncryptedVault } from './crypto'
import { currentVaultId } from './current'
import { loadDesktopDbDump, saveVaultExport } from './desktopStore'
import type { VaultFile } from './openVault'
import { getActiveVault, listVaults, vaultStorageKey } from './registry'
import { vaultFileContent, vaultFileExtension } from './saveVault'

/** Returns the name of the file and, on the desktop, its path. */
async function save(vaultId: string, content: string): Promise<{ name: string; path?: string }> {
  const name = `twice-${vaultId}-${formatLocalDay()}`
  if (isDesktopApp()) {
    const filename = `${name}.twice`
    return { name: filename, path: await saveVaultExport({ vaultId, filename, content }) }
  }
  const filename = `${name}${vaultFileExtension(content)}`
  return { name: filename, path: await saveFile(filename, content) }
}

export const exportVault = async () => save(currentVaultId(), await vaultFileContent())

/**
 * Save a file for each vault. With a password the vaults that are not encrypted
 * leave encrypted with it; the others stay as they are.
 */
export async function exportAllVaults(
  password?: string,
): Promise<{ saved: number; unreadable: string[] }> {
  const open = getActiveVault().id
  const encryption = password ? await createCryptoFromPassword(password) : null
  let saved = 0
  const unreadable: string[] = []

  for (const vault of listVaults()) {
    let content: string | null
    if (vault.id === open) {
      content = await vaultFileContent()
    } else if (isDesktopApp()) {
      try {
        content = await loadDesktopDbDump(vault.id)
      } catch {
        unreadable.push(vault.name)
        continue
      }
    } else {
      content = localStorage.getItem(vaultStorageKey(vault.id))
    }
    if (!content) continue
    if (encryption && !looksLikeEncryptedVault(content)) {
      content = await encryptPlainDump(content, encryption)
    }
    await save(vault.id, content)
    saved += 1
  }
  return { saved, unreadable }
}

const BLOCK = 512

/** Far more than any vault: its documents are files of their own. It is read whole, in memory. */
const MAX_VAULT_MB = 256

function checkVaultSize(bytes: number): void {
  if (bytes > MAX_VAULT_MB * 1024 * 1024) {
    throw new Error(tr('the vault in this file is over {0} MB, too large to open', MAX_VAULT_MB))
  }
}

/** Read an exported file; a backup, or one from a browser, is only the text of the vault. */
export async function readVaultFile(file: Blob): Promise<VaultFile> {
  const attachments = new Map<string, Blob>()
  if ((await file.slice(257, 262).text()) !== 'ustar') {
    checkVaultSize(file.size)
    return { text: await file.text(), attachments }
  }
  let text = ''
  for (let at = 0; at + BLOCK <= file.size; ) {
    const header = await file.slice(at, at + BLOCK).text()
    const field = (start: number, length: number) => header.slice(start, start + length).split('\0')[0].trim()
    const name = field(0, 100)
    // Two empty blocks end it.
    if (!name) break
    const size = parseInt(field(124, 12), 8)
    if (name === 'vault') checkVaultSize(size)
    const content = file.slice(at + BLOCK, at + BLOCK + size)
    if (content.size !== size) throw new Error(tr('the file is cut short'))
    if (name === 'vault') text = await content.text()
    else attachments.set(name.split('/').at(-1)!, content)
    at += BLOCK + Math.ceil(size / BLOCK) * BLOCK
  }
  return { text, attachments }
}
