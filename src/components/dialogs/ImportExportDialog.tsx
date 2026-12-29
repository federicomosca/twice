import { IconExport, IconImport } from '../common/KindIcons'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from './Dialog'

type Props = {
  onExport: () => void
  onImport: () => void
  onClose: () => void
}

/** Modal for vault .b64 Export / Import (sidebar brand-nav). */
export function ImportExportDialog({ onExport, onImport, onClose }: Props) {
  return (
    <Dialog
      title={tr('Import / Export')}
      className="import-export-modal"
      onClose={onClose}
      actions={
        <button autoFocus type="button" className="ghost" onClick={onClose}>
          {tr('Close')}
        </button>
      }
    >
      <p className="muted small import-export-lead">{tr('Move this vault between PCs with a dump file (USB or file copy). Export downloads plaintext ')}<code>.b64</code>{tr(' or an encrypted blob when Encrypt data is on; Import replaces the current vault (asks for the password if the file is encrypted).')}</p>
      <div className="import-export-actions">
        <button
          type="button"
          className="ghost nav-icon-btn home-nav-icon import-export-action"
          onClick={onExport}
          title={tr('Export vault (.b64)')}
          aria-label={tr('Export')}
        >
          <IconExport />
          <span className="home-nav-label">{tr('Export')}</span>
        </button>
        <button
          type="button"
          className="ghost nav-icon-btn home-nav-icon import-export-action"
          onClick={onImport}
          title={tr('Import vault (.b64)')}
          aria-label={tr('Import')}
        >
          <IconImport />
          <span className="home-nav-label">{tr('Import')}</span>
        </button>
      </div>
    </Dialog>
  )
}
