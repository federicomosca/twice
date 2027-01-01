import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shareableUrl } from './urls.ts'

test('an address without secrets stays as it is', () => {
  for (const url of ['https://example.com/a%20b?q=x%2Fy&page=2#part', 'http://localhost:3000/?a=1&a=2', 'https://example.com/#/board?id=7']) {
    assert.equal(shareableUrl(url), url)
  }
})

test('secrets are hidden wherever they are in it', () => {
  for (const [url, clean] of [
    ['https://u:hunter@example.com/', 'https://example.com/'],
    ['https://example.com/?sig=hunter/2%2B&x=1', 'https://example.com/?sig=REDACTED&x=1'],
    ['https://example.com/?X-Amz-Signature=hunter&api_key=hunter', 'https://example.com/?X-Amz-Signature=REDACTED&api_key=REDACTED'],
    ['https://example.com/#/login?TOKEN=hunter', 'https://example.com/#/login?TOKEN=REDACTED'],
    ['https://example.com/?next=https%3A%2F%2Fa.example%2F%3Ftoken%3Dhunter', 'https://example.com/?next=REDACTED'],
    ['https://example.com/x;token=hunter', 'https://example.com/REDACTED'],
  ]) {
    assert.equal(shareableUrl(url!), clean)
  }
})
