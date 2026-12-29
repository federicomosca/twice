/**
 * The bridge to the desktop side of the app (Rust, in `src-tauri`). In a
 * browser there is none: `isDesktopApp` is false and commands fail.
 */
import { tr } from './i18n/tr'

type Invoke = <T>(
  command: string,
  args?: Record<string, unknown> | Uint8Array,
  options?: { headers: Record<string, string> },
) => Promise<T>

function bridge(): Invoke | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { __TAURI_INTERNALS__?: { invoke: Invoke } }
  return w.__TAURI_INTERNALS__?.invoke ?? null
}

export function isDesktopApp(): boolean {
  return bridge() !== null
}

/** Run a command of the desktop side. It rejects with the reason of a failure. */
export async function invokeDesktop<T = void>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const invoke = bridge()
  if (!invoke) throw new Error(tr('Tauri IPC unavailable for command: {0}', command))
  return invoke<T>(command, args)
}

/** Send bytes as they are; the rest goes in the headers, which take only plain letters. */
export async function sendBytes<T = void>(
  command: string,
  bytes: Uint8Array,
  values: Record<string, string>,
): Promise<T> {
  const invoke = bridge()
  if (!invoke) throw new Error(tr('Tauri IPC unavailable for command: {0}', command))
  const headers = Object.entries(values).map(([name, value]) => [name, encodeURIComponent(value)])
  return invoke<T>(command, bytes, { headers: Object.fromEntries(headers) })
}

/** For extras that can be missing (tray, taskbar): undefined when it fails. */
export async function tryDesktop<T = void>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T | undefined> {
  try {
    return await bridge()?.<T>(command, args)
  } catch {
    return undefined
  }
}
