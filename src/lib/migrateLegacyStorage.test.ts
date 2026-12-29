/** The choices kept on this computer, as older versions wrote them. */
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { migrateLegacyStorage, renameStoredNames } from './migrateLegacyStorage.ts'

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

test('legacy mtco.* localStorage keys are copied to twice.* once', () => {
  const store = useStorage([
    ['mtco.theme', 'dark'],
    ['mtco.workspaces.v1', '[{"id":"default"}]'],
    ['mtco.vault.a.sqlite.v5', 'DUMP'],
    ['twice.language.v1', 'it'],
    ['mtco.language.v1', 'en'],
  ])
  migrateLegacyStorage()
  assert.equal(store.get('twice.theme'), 'dark')
  assert.equal(store.get('twice.workspaces.v1'), '[{"id":"default"}]')
  assert.equal(store.get('mtco.theme'), 'dark', 'old key kept as safety copy')
  assert.equal(store.get('twice.vault.a.sqlite.v5'), 'DUMP')
  assert.equal(store.has('mtco.vault.a.sqlite.v5'), false, 'big dump is moved')
  assert.equal(store.get('twice.language.v1'), 'it', 'existing new key wins')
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
