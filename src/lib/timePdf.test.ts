import { test } from 'node:test'
import assert from 'node:assert/strict'
import { timePdf, type PdfReport } from './timePdf.ts'

const report = (rows: number): PdfReport => ({
  title: 'Tempo · 2026 dic (città)',
  subtitle: 'Tutto › “Portale”',
  total: 'Totale: 3h',
  slices: [
    { share: 75, color: '#24674a' },
    { share: 25, color: '#1d5fc4' },
  ],
  headers: ['Nome', 'Durata', '%'],
  rows: Array.from({ length: rows }, (_, i) => ({
    name: `Progetto ${i}`,
    time: '1h',
    percent: 1,
    color: '#24674a',
  })),
})

test('the file is ASCII and its index points at the objects', () => {
  const pdf = timePdf(report(3))
  assert.ok(pdf.startsWith('%PDF-1.4\n'))
  assert.ok([...pdf].every((c) => c.charCodeAt(0) < 128))
  assert.ok(pdf.includes('(Tempo \\267 2026 dic \\(citt\\340\\))'))
  const xref = Number(/startxref\n(\d+)/.exec(pdf)![1])
  assert.equal(pdf.slice(xref, xref + 4), 'xref')
  const offsets = [...pdf.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]))
  offsets.forEach((at, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, at)))
})

test('a long table continues on further pages', () => {
  assert.ok(timePdf(report(3)).includes('/Count 1 '))
  assert.ok(timePdf(report(90)).includes('/Count 3 '))
})
