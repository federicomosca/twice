import './oldVersions/storedNames'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { DesktopTitleBar } from './components/shell/TitleBar'
import { flushPersist } from './vault/saveVault'
import { isDesktopApp } from './lib/desktop'
import { applyCloseBehavior, QUIT_REQUESTED_EVENT, quitDesktopApp } from './lib/closeToTray'
import { installCrashLogging } from './lib/crashLog'
import { applyOpenAtLogin } from './lib/openAtLogin'
import { closeBehaviorPref, languagePref, openAtLoginPref, themePref } from './lib/appPrefs'
import '@fontsource-variable/inter'
import '@fontsource-variable/inter/wght-italic.css'
import './styles/index.css'

installCrashLogging()

/** Do this now and whenever the choice changes. */
function follow(pref: { subscribe: (listener: () => void) => void }, apply: () => void): void {
  apply()
  pref.subscribe(apply)
}
const { documentElement } = document
follow(themePref, () => documentElement.setAttribute('data-theme', themePref.load()))
follow(languagePref, () => documentElement.setAttribute('lang', languagePref.load()))
follow(openAtLoginPref, () => void applyOpenAtLogin())
follow(closeBehaviorPref, () => void applyCloseBehavior())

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
