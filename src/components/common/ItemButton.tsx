import type { Item } from '../../db/types'
import { useApp } from '../../app/AppContext'
import { dragItemInProject } from '../../lib/dnd'
import { StatusMark } from './StatusMark'

type Props = {
  item: Item
  onDragStart?: () => void
  onDragEnd?: () => void
}

/** An Item in a list of its project: click to open it, drag it to another Topic. */
export function ItemButton({ item, onDragStart, onDragEnd }: Props) {
  const { open } = useApp()
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        dragItemInProject(e, item.id, item.project_id)
        onDragStart?.()
      }}
      onDragEnd={onDragEnd}
      onClick={() => open({ kind: 'item', id: item.id })}
    >
      <StatusMark status={item.status} toRelease={item.to_release} stage={item.stage} />
      {item.title}
    </button>
  )
}
