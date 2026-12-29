import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildKnowledgeHtml } from './knowledgeHtml.ts'

test('the exported Knowledge has an index and escapes names and fields', () => {
  const html = buildKnowledgeHtml({
    project: '<P> & co',
    heading: 'Manuale',
    date: 'today',
    sheet: { title: 'Scheda', rows: [{ label: 'Accessi', value: '<b>vault</b>' }] },
    areas: [{ title: '<img src=x>', html: '<p>text</p>' }],
  })
  assert.ok(html.includes('<h1>&#60;P&#62; &#38; co</h1>'))
  assert.ok(!html.includes('<img src=x>'))
  assert.ok(html.includes('<a href="#area-2">&#60;img'))
  assert.ok(html.includes('<section id="area-2">'))
  assert.ok(html.includes('<p>text</p>'))
  assert.ok(html.includes('<dt>Accessi</dt><dd>&#60;b&#62;vault&#60;/b&#62;</dd>'))
})
