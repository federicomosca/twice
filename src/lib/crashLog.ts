type TauriInternals = {
  invoke: <T>(
    cmd: string,
    args?: Record<string, unknown>,
    options?: unknown,
  ) => Promise<T>
}

function getInvoke(): TauriInternals['invoke'] | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { __TAURI_INTERNALS__?: TauriInternals }
  return w.__TAURI_INTERNALS__?.invoke ?? null
}

function isDesktopRuntime(): boolean {
  return getInvoke() != null
}

function serializeUnknown(err: unknown): string {
  if (err instanceof Error) {
    return `${err.name}: ${err.message}${err.stack ? `\n${err.stack}` : ''}`
  }
  try {
    return JSON.stringify(err)
  } catch {
    return String(err)
  }
}

/** Append a line to `%APPDATA%\\it.dogs.twice\\twice.log` on desktop. */
export async function appendCrashLog(
  level: string,
  message: string,
): Promise<void> {
  if (!isDesktopRuntime()) return
  const invoke = getInvoke()
  if (!invoke) return
  try {
    await invoke('append_log', { level, message: message.slice(0, 8000) })
  } catch {
    // Avoid recursive logging loops.
  }
}

export async function getCrashLogPath(): Promise<string | null> {
  if (!isDesktopRuntime()) return null
  const invoke = getInvoke()
  if (!invoke) return null
  try {
    return await invoke<string>('get_log_path')
  } catch {
    return null
  }
}

let installed = false

/** Install once: window error + unhandledrejection → AppData log. */
export function installCrashLogging(): void {
  if (installed || typeof window === 'undefined') return
  installed = true

  void appendCrashLog('INFO', `Renderer ready (${navigator.userAgent})`)

  window.addEventListener('error', (event) => {
    const parts = [
      event.message || 'window.error',
      event.filename ? `at ${event.filename}:${event.lineno}:${event.colno}` : '',
      event.error ? serializeUnknown(event.error) : '',
    ].filter(Boolean)
    void appendCrashLog('ERROR', parts.join(' | '))
  })

  window.addEventListener('unhandledrejection', (event) => {
    void appendCrashLog(
      'ERROR',
      `unhandledrejection: ${serializeUnknown(event.reason)}`,
    )
  })
}
