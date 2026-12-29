import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

const storage = new Map<string, string>()
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  },
})
const { boolPref, choicePref, jsonPref, withDefaults } = await import('./pref.ts')

beforeEach(() => storage.clear())

test('a value of another version gives the default', () => {
  const size = choicePref('size', [5, 30], 30)
  const open = boolPref('open', true)
  storage.set('size', '7')
  storage.set('open', 'maybe')
  assert.equal(size.load(), 30)
  assert.equal(open.load(), true)
  size.save(5)
  open.save(false)
  assert.equal(size.load(), 5)
  assert.equal(open.load(), false)
})

test('a stored object keeps only the fields of the right type', () => {
  const defaults = { on: false, keep: 7, error: null as string | null, paths: ['a'] }
  const settings = jsonPref('settings', (stored) => withDefaults(defaults, stored))
  storage.set('settings', '{"on":true,"keep":"9","error":"full","paths":{},"old":1}')
  assert.deepEqual(settings.load(), { on: true, keep: 7, error: 'full', paths: ['a'] })
  for (const broken of ['{', 'null', '3']) {
    storage.set('settings', broken)
    assert.deepEqual(settings.load(), defaults)
  }
})

test('who follows a choice hears of each change until it stops', () => {
  const open = boolPref('open', false)
  const heard: boolean[] = []
  const stop = open.subscribe(() => heard.push(open.load()))
  open.save(true)
  stop()
  open.save(false)
  assert.deepEqual(heard, [true])
})
