import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comboFromEvent, reservedReason } from './shortcutPref.ts'

const press = (key: string, code: string, mods: Record<string, boolean>) => ({
  key,
  code,
  altKey: false,
  ctrlKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods,
})

test('a combination needs Alt or Ctrl', () => {
  assert.equal(comboFromEvent(press('k', 'KeyK', {})), null)
  assert.equal(comboFromEvent(press('k', 'KeyK', { shiftKey: true })), null)
  assert.equal(comboFromEvent(press('k', 'KeyK', { altKey: true })), 'Alt+K')
  assert.equal(comboFromEvent(press('Alt', 'AltLeft', { altKey: true })), null)
})

test('digits follow the physical key', () => {
  assert.equal(comboFromEvent(press('¡', 'Digit1', { altKey: true })), 'Alt+1')
})

test('AltGr and editing keys are reserved', () => {
  assert.ok(reservedReason('Ctrl+Alt+E'))
  assert.ok(reservedReason('Ctrl+C'))
  assert.equal(reservedReason('Ctrl+Shift+K'), null)
})
