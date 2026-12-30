/** The vault exists but could not be read. Its file is left untouched. */
export class VaultUnreadableError extends Error {
  constructor(detail: string) {
    super(detail)
    this.name = 'VaultUnreadableError'
  }
}

/** The vault is of a version that this one does not open. Its file is left untouched. */
export class VaultVersionError extends VaultUnreadableError {}

/** Message of anything thrown (Tauri commands reject with plain strings). */
export function errorDetail(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
