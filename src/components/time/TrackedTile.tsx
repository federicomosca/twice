import { formatTrackedDuration } from '../../lib/duration'
import { tr } from '../../lib/i18n/tr'
import { IconTimeline } from '../common/KindIcons'

/** The time tracked on a Topic or an Item, in large. */
export function TrackedTile({ ms }: { ms: number }) {
  const time = formatTrackedDuration(ms)
  return (
    <div
      className="topic-tracked-tile"
      title={tr('Tracked time')}
      aria-label={tr('Tracked time {0}', time)}
    >
      <IconTimeline className="kind-icon topic-tracked-clock" />
      <span className="tracked-total">{time}</span>
    </div>
  )
}
