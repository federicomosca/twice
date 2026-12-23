import { useEffect, useState, type MouseEvent } from 'react'
import { isDesktopApp } from '../db/desktopStore'
import { tr } from '../lib/i18n/tr'
import { useI18n } from '../hooks/useI18n'

type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>

function getInvoke(): Invoke | null {
  const w = window as unknown as {
    __TAURI_INTERNALS__?: { invoke: Invoke }
  }
  return w.__TAURI_INTERNALS__?.invoke ?? null
}

async function win<T = void>(cmd: string): Promise<T | undefined> {
  try {
    return await getInvoke()?.<T>(`plugin:window|${cmd}`)
  } catch {
    return undefined
  }
}

/**
 * Window chrome drawn in the app's own colors (the native frame is off on
 * desktop). Close goes through the normal close request, so the tray /
 * quit preference keeps working.
 */
export function TitleBar() {
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    const sync = () => void win<boolean>('is_maximized').then((v) => setMaximized(Boolean(v)))
    sync()
    window.addEventListener('resize', sync)
    return () => window.removeEventListener('resize', sync)
  }, [])

  const onDragStart = (e: MouseEvent) => {
    if (e.button !== 0) return
    void win(e.detail === 2 ? 'toggle_maximize' : 'start_dragging')
  }

  return (
    <div className="titlebar" onMouseDown={onDragStart}>
      <span className="titlebar-title">{tr('TWICE')}</span>
      <div className="titlebar-controls" onMouseDown={(e) => e.stopPropagation()}>
        <button type="button" aria-label={tr('Minimize')} onClick={() => void win('minimize')}>
          <svg viewBox="0 0 12 12" width="12" height="12"><path d="M2 6h8" /></svg>
        </button>
        <button
          type="button"
          aria-label={maximized ? tr('Restore') : tr('Maximize')}
          onClick={() => void win('toggle_maximize')}
        >
          {maximized ? (
            <svg viewBox="0 0 12 12" width="12" height="12"><path d="M4 2.5h5.5V8M2.5 4H8v5.5H2.5z" /></svg>
          ) : (
            <svg viewBox="0 0 12 12" width="12" height="12"><rect x="2.5" y="2.5" width="7" height="7" /></svg>
          )}
        </button>
        <button type="button" className="close" aria-label={tr('Close')} onClick={() => void win('close')}>
          <svg viewBox="0 0 12 12" width="12" height="12"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" /></svg>
        </button>
      </div>
    </div>
  )
}

/** Renders the bar only inside the desktop shell. */
export function DesktopTitleBar() {
  useI18n() // re-render when the language changes: this sits outside App.
  if (!isDesktopApp()) return null
  return <TitleBar />
}
