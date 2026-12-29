import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { changelogText } from '../../scripts/changelog.mjs'

const read = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8').replaceAll('\r', '')

test('CHANGELOG.md is up to date (else run `npm run changelog`)', () => {
  assert.equal(read('CHANGELOG.md'), changelogText())
})

test('the app and its desktop side have the same version, and its release notes', () => {
  const { version } = JSON.parse(read('package.json'))
  assert.equal(JSON.parse(read('src-tauri/tauri.conf.json')).version, version)
  assert.equal(/^version = "(.*)"/m.exec(read('src-tauri/Cargo.toml'))?.[1], version)
  assert.equal(JSON.parse(read('src/changelog.json'))[0].version, version)
})

test('every release note is in both languages', () => {
  for (const { items, ...release } of JSON.parse(read('src/changelog.json'))) {
    for (const text of [release, ...items]) assert.ok(text.en && text.it, text.en ?? release.version)
  }
})
