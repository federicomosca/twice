import { listTree } from './queries'
import { exportVaultFileContent } from './client'

export type WorkspaceExport = {
  exported_at: string
  organization: string
  accounts: ReturnType<typeof listTree>
  time_entries: Array<Record<string, unknown>>
  activity_events: Array<Record<string, unknown>>
}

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
