import './lib/migrateLegacyStorage'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { DesktopTitleBar } from './components/TitleBar'
import { flushPersist } from './db/client'
import { isDesktopApp } from './db/desktopStore'
import { QUIT_REQUESTED_EVENT, quitDesktopApp } from './lib/closeToTray'
import { installCrashLogging } from './lib/crashLog'
import { applyDocumentLanguage } from './lib/i18n'
import '@fontsource-variable/inter'
import '@fontsource-variable/inter/wght-italic.css'
import './index.css'

installCrashLogging()
applyDocumentLanguage()
if (isDesktopApp()) document.body.classList.add('has-titlebar')

// Changes are saved shortly after they are made: do not leave before that.
window.addEventListener(QUIT_REQUESTED_EVENT, () => void quitDesktopApp())
window.addEventListener('pagehide', () => void flushPersist())

// A file dropped on the window would replace the app with that file. A page
// that takes files has already claimed the event: leave that one alone.
for (const type of ['dragover', 'drop'] as const) {
  window.addEventListener(type, (e) => {
    if (e.defaultPrevented || !e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'none'
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DesktopTitleBar />
    <App />
  </StrictMode>,
)
