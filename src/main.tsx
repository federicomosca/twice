import './lib/migrateLegacyStorage'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { DesktopTitleBar } from './components/TitleBar'
import { isDesktopApp } from './db/desktopStore'
import { installCrashLogging } from './lib/crashLog'
import { applyDocumentLanguage } from './lib/i18n'
import '@fontsource-variable/inter'
import '@fontsource-variable/inter/wght-italic.css'
import './index.css'

installCrashLogging()
applyDocumentLanguage()
if (isDesktopApp()) document.body.classList.add('has-titlebar')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DesktopTitleBar />
    <App />
  </StrictMode>,
)
