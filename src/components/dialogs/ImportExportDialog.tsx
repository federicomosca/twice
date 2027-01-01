import { IconExport, IconImport } from '../common/KindIcons'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from './Dialog'

type Props = {
  onExport: () => void
  onImport: () => void
  onClose: () => void
}

/** Export and import of the vault, from the sidebar. */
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
      <p className="muted small import-export-lead">{tr('Export saves the whole vault in one file, documents included, to open it on another PC. It is encrypted only when the vault has a password. Import brings in the vault of a file: if the open one has data, you choose between a new vault, adding and replacing.')}</p>
      <div className="import-export-actions">
        <button
          type="button"
          className="ghost nav-icon-btn home-nav-icon import-export-action"
          onClick={onExport}
          title={tr('Export this vault')}
          aria-label={tr('Export')}
        >
          <IconExport />
          <span className="home-nav-label">{tr('Export')}</span>
        </button>
        <button
          type="button"
          className="ghost nav-icon-btn home-nav-icon import-export-action"
          onClick={onImport}
          title={tr('Import a vault')}
          aria-label={tr('Import')}
        >
          <IconImport />
          <span className="home-nav-label">{tr('Import')}</span>
        </button>
      </div>
    </Dialog>
  )
}
