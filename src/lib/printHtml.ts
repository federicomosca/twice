/**
 * Open the system print dialog for an HTML page (choose “Save as PDF” there).
 * The page is rendered in a hidden frame so the app itself is not printed.
 */
export function printHtml(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe')
    frame.setAttribute('aria-hidden', 'true')
    frame.style.cssText =
      'position:fixed;left:-10000px;top:0;width:1100px;height:800px;border:0'
    const cleanup = () => {
      window.clearTimeout(fallback)
      frame.remove()
      resolve()
    }
    const fallback = window.setTimeout(cleanup, 10 * 60_000)
    frame.onload = () => {
      const win = frame.contentWindow
      if (!win) {
        window.clearTimeout(fallback)
        frame.remove()
        reject(new Error('Could not open the print view'))
        return
      }
      win.addEventListener('afterprint', cleanup)
      win.focus()
      win.print()
    }
    frame.srcdoc = html
    document.body.appendChild(frame)
  })
}
