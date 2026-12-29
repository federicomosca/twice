/**
 * Stands in for the desktop side in the tests: vault files live in `disk`, the
 * preferences in `storage`. Import it before the app's own modules.
 */
type Client = typeof import('../db/client.ts')

/** Vault files by workspace folder. */
export const disk = new Map<string, string>()
export const storage = new Map<string, string>()
/** Set to a message to make the next reads / writes fail like the OS would. */
export const failing: { read: string | null; write: string | null } = {
  read: null,
  write: null,
}

export function resetDesktop(): void {
  disk.clear()
  storage.clear()
  failing.read = null
  failing.write = null
}

async function invoke(cmd: string, args: Record<string, string> = {}) {
  if (cmd === 'load_db_dump') {
    if (failing.read) throw failing.read
    return disk.get(args.workspaceId) ?? null
  }
  if (cmd === 'save_db_dump') {
    if (failing.write) throw failing.write
    disk.set(args.workspaceId, args.data)
  }
  return null
}

const g = globalThis as Record<string, unknown>
g.localStorage = {
  get length() {
    return storage.size
  },
  key: (i: number) => [...storage.keys()][i] ?? null,
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => void storage.set(k, String(v)),
  removeItem: (k: string) => void storage.delete(k),
}
g.window = { __TAURI_INTERNALS__: { invoke }, dispatchEvent: () => true }
// The failures above are expected: they do not need a trace each.
console.error = () => {}

let launches = 0
/** A fresh copy of the DB client, like starting the app again. */
export async function launch(): Promise<Client> {
  launches += 1
  return (await import(`../db/client.ts?launch=${launches}`)) as Client
}
