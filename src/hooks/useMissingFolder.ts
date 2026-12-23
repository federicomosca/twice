import { useState } from 'react'
import { createFolder, getFolderState } from '../db/desktopStore'
import { tr } from '../lib/i18n/tr'

/**
 * Before a folder is used: if it does not exist, hold it as `missing` so the
 * user can be asked to create it; if the path is wrong, say why.
 */
export function useMissingFolder() {
  const [missing, setMissing] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  /** True when the folder can be used now. */
  const check = async (folder: string): Promise<boolean> => {
    setError(null)
    try {
      const state = await getFolderState(folder)
      if (state === 'ok') return true
      if (state === 'missing') setMissing(folder)
      else if (state === 'file') setError(tr('This is a file, not a folder: {0}', folder))
      else setError(tr('Enter the full path of the folder: {0}', folder))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
    return false
  }

  /** True when the folder now exists. */
  const create = async (): Promise<boolean> => {
    if (!missing) return false
    setMissing(null)
    try {
      await createFolder(missing)
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      return false
    }
  }

  return {
    missing,
    error,
    check,
    create,
    dismiss: () => setMissing(null),
    clearError: () => setError(null),
  }
}
