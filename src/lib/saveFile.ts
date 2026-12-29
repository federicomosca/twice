import { saveExportBytes, saveExportFile } from '../vault/desktopStore'
import { isDesktopApp } from './desktop'

/**
 * Give a file to the user. On the desktop it goes into Downloads and its full
 * path is returned; in a browser it is a download, whose place is not known.
 */
export async function saveFile(name: string, content: string | Blob): Promise<string | undefined> {
  if (!isDesktopApp()) {
    downloadFile(name, content)
    return undefined
  }
  return typeof content === 'string'
    ? saveExportFile(name, content)
    : saveExportBytes(name, new Uint8Array(await content.arrayBuffer()))
}

export function downloadFile(name: string, content: string | Blob): void {
  const url = URL.createObjectURL(new Blob([content]))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
