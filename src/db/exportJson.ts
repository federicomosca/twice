import { exportVaultFileContent } from './client'


/** Export plaintext `.b64` or encrypted `.twiceenc.json` depending on vault crypto. */
export async function exportWorkspaceDumpAsync(): Promise<{
  filename: string
  content: string
}> {
  return exportVaultFileContent()
}

export function downloadJsonFile(filename: string, content: string): void {
  const mime = filename.endsWith('.b64')
    ? 'text/plain;charset=utf-8'
    : 'application/json;charset=utf-8'
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
