/** The vault exists but could not be read. Its file is left untouched. */
export class VaultUnreadableError extends Error {
  constructor(detail: string) {
    super(detail)
    this.name = 'VaultUnreadableError'
  }
}

/** Message of anything thrown (Tauri commands reject with plain strings). */
export function errorDetail(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
