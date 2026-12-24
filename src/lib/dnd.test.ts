import assert from 'node:assert/strict'
import { test } from 'node:test'
import { acceptInProject, dragItemInProject, draggedItemId } from './dnd.ts'

function fakeDrag() {
  const data = new Map<string, string>()
  return {
    preventDefault() {},
    dataTransfer: {
      get types() {
        return [...data.keys()]
      },
      setData: (type: string, value: string) => void data.set(type.toLowerCase(), value),
      getData: (type: string) => data.get(type) ?? '',
    } as unknown as DataTransfer,
  }
}

test('an Item can be dropped only inside its own project', () => {
  const e = fakeDrag()
  dragItemInProject(e, 'item-1', 'Project-A')
  assert.equal(acceptInProject(e, 'Project-A'), true)
  assert.equal(acceptInProject(e, 'Project-B'), false)
  assert.equal(draggedItemId(e), 'item-1')
})
