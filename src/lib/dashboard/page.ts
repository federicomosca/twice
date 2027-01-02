/**
 * The one page of the team. It holds no data: it loads the file of each person
 * from its own folder (`data.ts`) and `browser.js` shows them. So it is written
 * again only when someone joins or leaves, or when this version has a newer one.
 */
import css from './browser.css?raw'
import js from './browser.js?raw'

export const PAGE_NAME = 'twice-dashboard.html'

/** Raise it when `browser.js`, `browser.css` or the text below change. */
const PAGE_VERSION = 7

const LOGO = `<svg class="logo" viewBox="0 0 128 128" aria-hidden="true"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#17302a"/><stop offset="1" stop-color="#0a1512"/></linearGradient><linearGradient id="arc" x1="22" y1="22" x2="106" y2="106" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#8fffd0"/><stop offset="1" stop-color="#14a06a"/></linearGradient></defs><rect width="128" height="128" rx="30" fill="url(#bg)"/><g transform="rotate(-45 64 64)"><g fill="none" stroke="url(#arc)" stroke-width="9" stroke-linecap="round"><path d="M93.7 34.3 A42 42 0 1 0 93.7 93.7"/><path d="M81 47 A24 24 0 1 0 81 81"/></g><circle cx="64" cy="64" r="9" fill="#8fffd0"/></g></svg>`

/** As a browser reads it, and so as it must be for the hash. */
const text = (file: string) => file.replaceAll('\r\n', '\n')

/** True when the page can stay: same people and version, or made by a newer Twice. */
export function isPageCurrent(page: string, files: string[]): boolean {
  const version = Number(/<meta name="twice-dashboard" content="(\d+)">/.exec(page)?.[1] ?? 0)
  const loaded = [...page.matchAll(/<script src="([^"]+)"/g)].map((match) => match[1])
  return version > PAGE_VERSION || (version === PAGE_VERSION && loaded.join() === files.join())
}

/** `files` are names already checked by the desktop side. */
export async function renderDashboardPage(files: string[]): Promise<string> {
  const script = text(js)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(script))
  const hash = btoa(String.fromCharCode(...new Uint8Array(digest)))
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Twice</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'self' 'sha256-${hash}'; base-uri 'none'; form-action 'none'">
<meta name="twice-dashboard" content="${PAGE_VERSION}">
<meta name="viewport" content="width=device-width,initial-scale=1"><style>${text(css)}</style></head><body>
<div class="shell"><div class="side"><div class="brand">${LOGO}<span></span></div><nav></nav><button type="button" class="pdf"></button></div>
<div class="wrap"><h1></h1><main></main></div></div>
<dialog></dialog>
<script>${script}</script>
${files.map((file) => `<script src="${file}" charset="utf-8"></script>`).join('\n')}
</body></html>
`
}
