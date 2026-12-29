import { useEffect, useState } from 'react'
import { getDesktopVaultDir, revealInFolder } from '../../db/desktopStore'
import { quitDesktopApp } from '../../lib/closeToTray'
import {
  getActiveWorkspace,
  listWorkspaces,
  setActiveWorkspaceId,
} from '../../lib/workspaces'
import { tr } from '../../lib/i18n/tr'

/** Start-up stop: the vault is there but unreadable, and was not touched. */
export function VaultErrorScreen({ detail }: { detail: string }) {
  const active = getActiveWorkspace()
  const others = listWorkspaces().filter((w) => w.id !== active.id)
  const [folder, setFolder] = useState<string | null>(null)

  useEffect(() => {
    void getDesktopVaultDir(active.id).then(setFolder)
  }, [active.id])

  return (
    <div className="boot-error">
      <div className="vault-error" role="alert">
        <div className="boot-brand">{tr('TWICE')}</div>
        <h1>“{active.name}{tr('” can’t be opened')}</h1>
        <p>{tr('The vault is there, but TWICE could not read it. Nothing was changed and nothing will be saved until it opens.')}</p>
        <ul>
          <li>{tr('Another program may be using the file: wait a moment, then try again.')}</li>
          <li>{tr('If it still fails, the file may be damaged. Quit TWICE, move the file to another folder (do not delete it), start TWICE and import your latest backup from Vault settings → Data.')}</li>
        </ul>
        {folder ? <p className="vault-error-detail">{folder}</p> : null}
        <p className="vault-error-detail">{detail}</p>
        <div className="vault-error-actions">
          <button type="button" onClick={() => window.location.reload()}>{tr('Try again')}</button>
          {folder ? (
            <button
              type="button"
              className="ghost"
              onClick={() => void revealInFolder(folder).catch(() => {})}
            >{tr('Open folder')}</button>
          ) : null}
          {others.map((w) => (
            <button
              key={w.id}
              type="button"
              className="ghost"
              onClick={() => {
                setActiveWorkspaceId(w.id)
                window.location.reload()
              }}
            >{tr('Open “')}{w.name}”
            </button>
          ))}
          {folder ? (
            <button
              type="button"
              className="ghost"
              onClick={() => void quitDesktopApp()}
            >{tr('Quit')}</button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
