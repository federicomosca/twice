import { revealInFolder } from '../vault/desktopStore'
import { tr } from '../lib/i18n/tr'

/** A short message at the bottom of the window; `path` adds a button that shows the file. */
export function FlashToast({ message, path }: { message: string; path?: string }) {
  return (
    <div className="flash-toast" role="status">
      <span className="one-line">{message}</span>
      {path ? (
        <button
          type="button"
          className="flash-toast-open"
          title={path}
          onClick={() => void revealInFolder(path)}
        >
          {tr('Open')}
        </button>
      ) : null}
    </div>
  )
}
