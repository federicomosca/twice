/** The choices kept on this computer, as older versions wrote them. */
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { renameStoredNames } from './migrateLegacyStorage.ts'

function useStorage(entries: [string, string][]): Map<string, string> {
  const store = new Map(entries)
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    get length() {
      return store.size
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  }
  return store
}

afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage
})

test('the pages, shortcuts and records of 3.2.0 take the names of today', () => {
  const store = useStorage([
    ['twice.lastPage.v1.default', '{"kind":"manual","id":"p1"}'],
    ['twice.defaultPage.v1', 'schematic'],
    ['twice.shortcuts.v1', '{"sal":"Alt+Z","notes":"Alt+M"}'],
    ['twice.timeDash.v2', '{"period":"week","group":"tema"}'],
    ['twice.timerSession.v1', '{"kind":"tema","id":"t1","status":"paused","accumulatedMs":5}'],
    ['twice.temaNotesOpen.v1', '0'],
    ['twice.itemListSort.v2', '{"field":"manual","dir":"asc"}'],
    ['twice.workspaces.v1', '{"workspaces":[]}'],
  ])
  renameStoredNames()
  const once = [...store]
  renameStoredNames()
  assert.deepEqual([...store], once)
  assert.equal(store.get('twice.defaultPage.v1'), 'pickup')
  assert.equal(store.get('twice.shortcuts.v1'), '{"progress":"Alt+Z","notes":"Alt+M"}')
  assert.equal(store.get('twice.timeDash.v2'), '{"period":"week","group":"topic"}')
  assert.equal(JSON.parse(store.get('twice.timerSession.v1')!).kind, 'topic')
  assert.equal(JSON.parse(store.get('twice.lastPage.v1.default')!).kind, 'knowledge')
  assert.equal(store.get('twice.topicNotesOpen.v1'), '0')
  assert.equal(store.has('twice.temaNotesOpen.v1'), false)
  assert.equal(store.get('twice.itemListSort.v2'), '{"field":"manual","dir":"asc"}')
  assert.equal(store.get('twice.workspaces.v1'), '{"workspaces":[]}')
})
