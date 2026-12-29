import { isDesktopApp } from '../lib/desktop'
import { formatLocalDay } from '../lib/formatDate'
import { saveFile } from '../lib/saveFile'
import {
  createCryptoFromPassword,
  encryptPlainDump,
  looksLikeEncryptedVault,
} from '../lib/vaultCrypto'
import { getActiveVault, listVaults, vaultStorageKey } from '../lib/vaults'
import { exportVaultFileContent } from './client'
import { loadDesktopDbDump } from './desktopStore'

/**
 * Save a file for each vault. With a password the vaults that are not encrypted
 * leave encrypted with it; the others stay as they are.
 */
export async function exportAllVaults(
  password?: string,
): Promise<{ saved: number; unreadable: string[] }> {
  const open = getActiveVault().id
  const today = formatLocalDay()
  const encryption = password ? await createCryptoFromPassword(password) : null
  let saved = 0
  const unreadable: string[] = []

  for (const vault of listVaults()) {
    let content: string | null
    if (vault.id === open) {
      content = (await exportVaultFileContent()).content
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
      content = await encryptPlainDump(content, encryption.key, encryption.meta)
    }
    const extension = looksLikeEncryptedVault(content) ? 'twiceenc.json' : 'b64'
    await saveFile(`twice-${vault.id}-${today}.${extension}`, content)
    saved += 1
  }
  return { saved, unreadable }
}
