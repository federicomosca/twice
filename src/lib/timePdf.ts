/**
 * The Time report as a PDF file: heading, total, donut and table. Written by
 * hand and in plain ASCII, so it needs no library and saves like any text.
 */

export type PdfRow = { name: string; time: string; percent: number; color: string }

export type PdfReport = {
  title: string
  subtitle: string
  total: string
  /** Parts of the donut; `share` is 0–100. */
  slices: { share: number; color: string }[]
  headers: [string, string, string]
  rows: PdfRow[]
}

/** A4, in points. */
const WIDTH = 595
const HEIGHT = 842
const MARGIN = 50
const LINE = 20

/** Characters outside Latin-1 that the standard font encoding still has. */
const WIN_ANSI: Record<string, number> = {
  '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94,
  '•': 0x95, '–': 0x96, '—': 0x97, '›': 0x9b,
}

/** A PDF string: ASCII, with everything else as an octal escape. */
function pdfString(text: string): string {
  let out = ''
  for (const char of text.normalize('NFC')) {
    const code = WIN_ANSI[char] ?? char.codePointAt(0)!
    if (char === '(' || char === ')' || char === '\\') out += `\\${char}`
    else if (code >= 32 && code < 127) out += char
    else if (code >= 128 && code <= 255) out += `\\${code.toString(8).padStart(3, '0')}`
    else out += code < 32 ? ' ' : '?'
  }
  return `(${out})`
}

/** Helvetica widths (per 1000) of what durations and percentages are made of. */
const NARROW: Record<string, number> = { ' ': 278, m: 833, s: 500, '%': 889 }

function widthOf(text: string, size: number): number {
  return [...text].reduce((n, c) => n + (NARROW[c] ?? 556), 0) * (size / 1000)
}

const num = (n: number) => n.toFixed(2)

function rgb(hex: string): string {
  return [1, 3, 5].map((i) => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ')
}

function text(x: number, y: number, size: number, value: string, bold = false): string {
  return `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${num(x)} ${num(y)} Td ${pdfString(value)} Tj ET`
}

function textRight(x: number, y: number, size: number, value: string): string {
  return text(x - widthOf(value, size), y, size, value)
}

/** One ring segment, clockwise from the top, as Bézier curves. */
function segment(cx: number, cy: number, outer: number, inner: number, from: number, to: number): string {
  const angle = (percent: number) => Math.PI / 2 - (percent / 100) * 2 * Math.PI
  const point = (r: number, a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  const pair = (p: number[]) => `${num(p[0])} ${num(p[1])}`
  const arc = (r: number, a0: number, a1: number) => {
    // A curve is accurate up to a quarter turn.
    const steps = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2)))
    const step = (a1 - a0) / steps
    const k = (4 / 3) * Math.tan(step / 4) * r
    return Array.from({ length: steps }, (_, i) => {
      const s = a0 + i * step
      const e = s + step
      const p0 = point(r, s)
      const p3 = point(r, e)
      const c1 = [p0[0] - k * Math.sin(s), p0[1] + k * Math.cos(s)]
      const c2 = [p3[0] + k * Math.sin(e), p3[1] - k * Math.cos(e)]
      return `${pair(c1)} ${pair(c2)} ${pair(p3)} c`
    }).join('\n')
  }
  const a0 = angle(from)
  const a1 = angle(to)
  return [
    `${pair(point(outer, a0))} m`,
    arc(outer, a0, a1),
    `${pair(point(inner, a1))} l`,
    arc(inner, a1, a0),
    'h f',
  ].join('\n')
}

function pageContents(report: PdfReport): string[] {
  const pages: string[][] = [[]]
  let page = pages[0]
  let y = HEIGHT - MARGIN - 10
  page.push(text(MARGIN, y, 18, report.title, true))
  y -= 22
  page.push(text(MARGIN, y, 11, report.subtitle))
  y -= 28
  page.push(text(MARGIN, y, 15, report.total, true))
  y -= 20

  const radius = 85
  const cy = y - radius
  let drawn = 0
  for (const slice of report.slices) {
    page.push(`${rgb(slice.color)} rg`)
    page.push(segment(WIDTH / 2, cy, radius, radius * 0.6, drawn, drawn + slice.share))
    drawn += slice.share
  }
  page.push('0 0 0 rg')
  y = cy - radius - 36

  const right = WIDTH - MARGIN
  const header = () => {
    const [name, time, percent] = report.headers
    page.push(text(MARGIN + 18, y, 10, name, true))
    page.push(textRight(right - 60, y, 10, time))
    page.push(textRight(right, y, 10, percent))
    page.push(`0.7 G ${MARGIN} ${num(y - 6)} m ${right} ${num(y - 6)} l S`)
    y -= LINE + 2
  }
  header()
  for (const row of report.rows) {
    if (y < MARGIN) {
      page = []
      pages.push(page)
      y = HEIGHT - MARGIN
      header()
    }
    const name = row.name.length > 62 ? `${row.name.slice(0, 61)}…` : row.name
    page.push(`${rgb(row.color)} rg ${MARGIN} ${num(y)} 9 9 re f 0 0 0 rg`)
    page.push(text(MARGIN + 18, y, 10, name))
    page.push(textRight(right - 60, y, 10, row.time))
    page.push(textRight(right, y, 10, `${row.percent}%`))
    y -= LINE
  }
  return pages.map((p) => p.join('\n'))
}

/** The whole file; every character is one byte, so offsets are lengths. */
export function timePdf(report: PdfReport): string {
  const contents = pageContents(report)
  const font = (name: string) =>
    `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`
  // 1 catalogue, 2 page list, 3 and 4 fonts, then a page and its content each.
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${contents.length} /Kids [${contents.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    font('Helvetica'),
    font('Helvetica-Bold'),
    ...contents.flatMap((content, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ]),
  ]
  let file = '%PDF-1.4\n'
  const offsets = objects.map((object, i) => {
    const at = file.length
    file += `${i + 1} 0 obj\n${object}\nendobj\n`
    return at
  })
  const xref = file.length
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  file += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return file
}
