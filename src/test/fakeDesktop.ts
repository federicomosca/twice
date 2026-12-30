/**
 * Stands in for the desktop side in the tests: vault files live in `disk`, the
 * preferences in `storage`. Import it before the app's own modules.
 */
type Client = typeof import('./client.ts')
type Bytes = Uint8Array<ArrayBuffer>

/** Vault files by vault folder. */
export const disk = new Map<string, string>()
/** The files of the documents beside each vault, by `<vault folder>/<id>`. */
export const attachments = new Map<string, Bytes>()
/** Backups by file name, and the files of the documents beside them, by id. */
export const backups = new Map<string, string>()
export const backedUp = new Map<string, Bytes>()
/** The last `.twice` exported. */
export const exported: { file: Blob | null } = { file: null }
export const storage = new Map<string, string>()
/** Set to a message to make the next reads / writes fail like the OS would. */
type Failure = string | null
export const failing: {
  read: Failure
  write: Failure
  backup: Failure
  /** The folder of the backups. */
  folder: Failure
  /** For the file of a document: null when it goes well. */
  attachment: () => Failure
} = { read: null, write: null, backup: null, folder: null, attachment: () => null }

/** The client in use: it saves shortly after a change, so let it finish. */
let current: Client | null = null

export async function resetDesktop(): Promise<void> {
  await current?.flushPersist()
  disk.clear()
  attachments.clear()
  backups.clear()
  backedUp.clear()
  storage.clear()
  exported.file = null
  Object.assign(failing, { read: null, write: null, backup: null, folder: null, attachment: () => null })
}

type Args = Record<string, string> & {
  ids: string[]
  encrypted: boolean
  remove: boolean
  damaged: boolean
  keep: number
}

const throwIf = (failure: Failure) => {
  if (failure) throw failure
}

/** The files of one vault, with their ids. */
const filesOf = (vaultId: string) =>
  [...attachments].flatMap(([path, file]) =>
    path.startsWith(`${vaultId}/`) ? [[path.slice(vaultId.length + 1), file] as const] : [],
  )

function bringBack(path: string, id: string): boolean {
  const copy = backedUp.get(id)
  if (copy) attachments.set(path, copy)
  return Boolean(copy)
}

const commands: Record<string, (args: Args) => unknown> = {
  load_db_dump({ vaultId }) {
    throwIf(failing.read)
    return disk.get(vaultId) ?? null
  },
  save_db_dump({ vaultId, data }) {
    throwIf(failing.write)
    disk.set(vaultId, data)
  },
  save_backup_file({ vaultId, filename, content, prefix, keep }) {
    throwIf(failing.backup)
    for (const [id, file] of filesOf(vaultId)) if (!backedUp.has(id)) backedUp.set(id, file)
    backups.set(filename, content)
    const copies = [...backups.keys()].filter((name) => name.startsWith(prefix)).sort().reverse()
    for (const old of copies.slice(keep)) backups.delete(old)
    return `C:\\backups\\${filename}`
  },
  vault_backups({ prefix, encrypted, remove }) {
    throwIf(failing.folder)
    const found = [...backups.keys()].filter(
      (name) => name.startsWith(prefix) && name.endsWith(encrypted ? '.json' : '.b64'),
    )
    if (remove) for (const name of found) backups.delete(name)
    return found.map((name) => `C:\\backups\\${name}`)
  },
  load_attachment({ vaultId, fileId, damaged }) {
    const path = `${vaultId}/${fileId}`
    if ((damaged || !attachments.has(path)) && !bringBack(path, fileId)) throw 'attachment not found'
    return attachments.get(path)!.slice().buffer
  },
  missing_attachments: ({ vaultId, ids }) =>
    ids.filter((id) => !attachments.has(`${vaultId}/${id}`) && !bringBack(`${vaultId}/${id}`, id)),
  remove_attachments({ vaultId, ids }) {
    for (const id of ids) {
      attachments.delete(`${vaultId}/${id}`)
      backedUp.delete(id)
    }
  },
  save_vault_export({ vaultId, filename, content }) {
    const files = filesOf(vaultId).map(([id, file]) => tarEntry(`twice-attachments/${id}`, file))
    exported.file = new Blob([...tarEntry('vault', content), ...files.flat(), new Uint8Array(1024)])
    return `C:\\Downloads\\${filename}`
  },
}

/** A file in a tar, as the desktop side writes it: a header, then blocks of 512 bytes. */
function tarEntry(name: string, content: string | Bytes): Bytes[] {
  const bytes = new Uint8Array(Buffer.from(content))
  const header = Buffer.alloc(512)
  header.write(name, 0)
  header.write(bytes.length.toString(8).padStart(11, '0'), 124)
  header.write('ustar', 257)
  return [new Uint8Array(header), bytes, new Uint8Array(-bytes.length & 511)]
}

/** Bytes come with the rest in the headers. */
async function invoke(cmd: string, args: Args | Bytes, options?: { headers: Record<string, string> }) {
  if (!(args instanceof Uint8Array)) return commands[cmd]?.(args) ?? null
  if (cmd === 'save_attachment') {
    throwIf(failing.attachment())
    attachments.set(`${options!.headers['vault-id']}/${options!.headers['file-id']}`, args.slice())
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
/** A fresh copy of `src/vault`, like closing the app and starting it again. */
export async function launch(): Promise<Client> {
  await current?.flushPersist()
  launches += 1
  current = (await import(`./client.ts?launch=${launches}`)) as Client
  return current
}
