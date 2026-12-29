import { useReleases } from '../../hooks/useReleases'
import { tr } from '../../lib/i18n/tr'
import { PageHeader } from '../common/PageHeader'
import { ReleaseNotes } from './ReleaseNotes'

/** Every version of the app and what changed in it. Opened from Home. */
export function UpdatesView() {
  return (
    <div className="pane">
      <PageHeader title={tr('Updates')} kind={tr('Updates')}>
        <p className="muted small">{tr('Version history for TWICE — newest first.')}</p>
      </PageHeader>
      <ReleaseNotes releases={useReleases()} />
    </div>
  )
}
