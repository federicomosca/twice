import { useApp } from '../../app/AppContext'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import { linkHref } from '../../lib/linkHref'
import { openExternalUrl } from '../../vault/desktopStore'

/** Opens the link of an appointment; nothing when it has none. */
export function OpenUrlButton({ url }: { url: string }) {
  const { flash } = useApp()
  if (!url.trim()) return null
  return (
    <button
      type="button"
      className="appointment-open"
      title={url}
      onClick={() => void openExternalUrl(linkHref(url)).catch((err) => flash(errorDetail(err)))}
    >
      {tr('Open link')}
    </button>
  )
}
