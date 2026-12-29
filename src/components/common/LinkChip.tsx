import { tr } from '../../lib/i18n/tr'

type Props = {
  title: string
  onOpen: () => void
  onUnlink: () => void
}

/** A record linked to a page: click to open it, × to unlink it. */
export function LinkChip({ title, onOpen, onUnlink }: Props) {
  return (
    <span className="knowledge-topic">
      <button type="button" onClick={onOpen}>
        {title}
      </button>
      <button
        type="button"
        title={tr('Unlink')}
        aria-label={`${tr('Unlink')} · ${title}`}
        onClick={onUnlink}
      >
        ×
      </button>
    </span>
  )
}
