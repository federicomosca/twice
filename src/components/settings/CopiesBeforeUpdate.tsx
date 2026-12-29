import { useEffect, useState } from 'react'
import { useApp } from '../../app/AppContext'
import { copiesBeforeUpdate } from '../../vault/autoBackup'
import { revealInFolder } from '../../vault/desktopStore'
import { isDesktopApp } from '../../lib/desktop'
import { errorDetail } from '../../lib/errors'
import { formatDate } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { SettingBlock } from './SettingBlock'

/** The vault as it was before an update, until the user deletes it. */
export function CopiesBeforeUpdate() {
  const { flash, askDelete } = useApp()
  const [paths, setPaths] = useState<string[]>([])

  useEffect(() => {
    if (isDesktopApp()) copiesBeforeUpdate().then(setPaths, () => {})
  }, [])

  const failed = (err: unknown) => flash(errorDetail(err))
  const remove = () =>
    askDelete({
      title: tr('Delete the copy from before the update'),
      message: tr('Without it you cannot go back to the previous version. The vault you use now stays as it is.'),
      run: () => void copiesBeforeUpdate({ remove: true }).then(() => setPaths([]), failed),
    })

  if (paths.length === 0) return null
  const days = paths.map((path) => formatDate(/\d{4}-\d\d-\d\d/.exec(path.split(/[\\/]/).at(-1)!)?.[0]))
  return (
    <SettingBlock
      title={tr('Before the update')}
      hint={tr('The whole vault as the previous version left it ({0}). The new version changed its format: this copy is the only way back.', days.join(', '))}
    >
      <div className="vaults-io-actions">
        <button type="button" className="ghost" onClick={() => void revealInFolder(paths[0]).catch(failed)}>
          {tr('Show')}
        </button>
        <button type="button" className="ghost danger" onClick={remove}>
          {tr('Delete')}
        </button>
      </div>
    </SettingBlock>
  )
}
