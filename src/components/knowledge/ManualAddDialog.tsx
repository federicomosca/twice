import { useState } from 'react'
import { addTopicToManual, createManualPage, listManualPages, skipManualFor } from '../../db/manual'
import type { Tema } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from '../dialogs/Dialog'

type Props = {
  tema: Tema
  /** True when the Topic has just closed: “Not needed” is offered. */
  closing: boolean
  onClose: () => void
  onAdded: () => void
}

/** “Add to Knowledge?” — a few lines about a Topic, into one area. */
export function ManualAddDialog({ tema, closing, onClose, onAdded }: Props) {
  const [pages] = useState(() => listManualPages(tema.project_id))
  const [areaId, setAreaId] = useState(pages[0]?.id ?? '')
  const [areaName, setAreaName] = useState('')
  const [text, setText] = useState('')
  const canAdd = !!text.trim() && !!(areaId || areaName.trim())

  const add = () => {
    const target = areaId || createManualPage(tema.project_id, areaName).id
    addTopicToManual(target, tema.id, text)
    onAdded()
    onClose()
  }

  return (
    <Dialog
      title={tr('Add to Knowledge?')}
      message={
        closing ? tr('You closed “{0}”. What does the software do now?', tema.title) : tema.title
      }
      className="manual-dialog"
      onClose={onClose}
      closeOnClickOutside={false}
      onSubmit={add}
      actions={
        <>
          {closing ? (
            <button
              type="button"
              className="ghost manual-skip"
              onClick={() => {
                skipManualFor(tema.id)
                onClose()
              }}
            >{tr('Not needed')}</button>
          ) : null}
          <button type="button" className="ghost" onClick={onClose}>
            {closing ? tr('Later') : tr('Cancel')}
          </button>
          <button type="submit" disabled={!canAdd}>{tr('Add')}</button>
        </>
      }
    >
      <div
        className="prompt-dialog-body"
        // Enter adds; Shift+Enter is a new line.
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
          e.preventDefault()
          if (canAdd) add()
        }}
      >
        <textarea
          autoFocus
          rows={5}
          value={text}
          aria-label={tr('Text for Knowledge')}
          onChange={(e) => setText(e.target.value)}
        />
        {pages.length > 0 ? (
          <select value={areaId} aria-label={tr('Area')} onChange={(e) => setAreaId(e.target.value)}>
            {pages.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
            <option value="">{tr('New area…')}</option>
          </select>
        ) : null}
        {areaId ? null : (
          <input
            value={areaName}
            placeholder={tr('New area')}
            aria-label={tr('New area')}
            onChange={(e) => setAreaName(e.target.value)}
          />
        )}
      </div>
    </Dialog>
  )
}
