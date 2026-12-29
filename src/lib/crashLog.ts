import { tryDesktop } from './desktop'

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

/** Append a line to `twice.log`, in the data folder of the desktop app. */
export async function appendCrashLog(level: string, message: string): Promise<void> {
  await tryDesktop('append_log', { level, message: message.slice(0, 8000) })
}

export async function getCrashLogPath(): Promise<string | null> {
  return (await tryDesktop<string>('get_log_path')) ?? null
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
