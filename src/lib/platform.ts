import { isDesktopApp } from '../db/desktopStore'

/** True in the Linux desktop app (not in a browser on Linux). */
export function isLinuxApp(): boolean {
  return isDesktopApp() && /\bLinux\b/.test(navigator.userAgent)
}

/** What the system calls the app that shows folders. */
export function fileManagerName(): string {
  return isLinuxApp() ? 'the file manager' : 'File Explorer'
}
