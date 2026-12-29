/**
 * The pages of the Knowledge as an OpenDocument text (.odt): an open format,
 * which Word, LibreOffice and Google Docs open and edit.
 */
const MIME = 'application/vnd.oasis.opendocument.text'

const escape = (s: string) =>
  s
    // Control characters are not allowed in XML.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

/** Text of a paragraph: spaces, tabs and line ends survive. */
const text = (s: string) =>
  escape(s)
    .replace(/\t/g, '<text:tab/>')
    .replace(/\n/g, '<text:line-break/>')
    .replace(/ {2,}/g, (run) => ` <text:s text:c="${run.length - 1}"/>`)
    .replace(/^ /, '<text:s/>')

const p = (style: string, inner: string) => `<text:p text:style-name="${style}">${inner}</text:p>`

const link = (href: string, inner: string) =>
  `<text:a xlink:type="simple" xlink:href="${escape(href)}">${inner}</text:a>`

/** Bold, italic, struck and code, combined as needed: one style per mix. */
const MARKS = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', S: 's', DEL: 's', CODE: 'c' } as const

const PROPERTIES: Record<string, string> = {
  b: 'fo:font-weight="bold"',
  i: 'fo:font-style="italic"',
  s: 'style:text-line-through-style="solid"',
  c: 'style:font-name="Consolas"',
}

function runs(node: Node, marks: string, used: Set<string>): string {
  return [...node.childNodes]
    .map((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const inner = text(child.textContent ?? '')
        if (!inner || !marks) return inner
        used.add(marks)
        return `<text:span text:style-name="T_${marks}">${inner}</text:span>`
      }
      if (!(child instanceof HTMLElement)) return ''
      if (child.tagName === 'BR') return '<text:line-break/>'
      if (child.tagName === 'IMG') return text(child.getAttribute('alt') ?? '')
      const mark = MARKS[child.tagName as keyof typeof MARKS]
      const next = mark && !marks.includes(mark) ? [...marks, mark].sort().join('') : marks
      const inner = runs(child, next, used)
      const href = child.tagName === 'A' ? child.getAttribute('href') : null
      return href && /^(https?|mailto):/i.test(href) ? link(href, inner) : inner
    })
    .join('')
}

function list(el: Element, used: Set<string>): string {
  const style = el.tagName === 'OL' ? 'Numbers' : 'Bullets'
  const items = [...el.children].map((li) => {
    const task = li.getAttribute('data-checked')
    const own = li.cloneNode(true) as Element
    own.querySelectorAll('ul, ol, label').forEach((n) => n.remove())
    const box = task === null ? '' : task === 'true' ? '☒ ' : '☐ '
    const nested = [...li.querySelectorAll('ul, ol')].filter(
      (n) => n.parentElement?.closest('li') === li,
    )
    const inner = p('Item', box + runs(own, '', used)) + nested.map((n) => list(n, used)).join('')
    // A checkbox is its own marker: no bullet beside it.
    return task === null ? `<text:list-item>${inner}</text:list-item>` : inner
  })
  if (el.getAttribute('data-type') === 'taskList') return items.join('')
  return `<text:list text:style-name="${style}">${items.join('')}</text:list>`
}

const cell = (style: string, inner: string) =>
  `<table:table-cell table:style-name="${style}" office:value-type="string">${inner}</table:table-cell>`

function table(name: string, columns: string[], rows: string[]): string {
  return (
    `<table:table table:name="${name}" table:style-name="Table">` +
    columns.map((c) => `<table:table-column table:style-name="${c}"/>`).join('') +
    rows.map((r) => `<table:table-row>${r}</table:table-row>`).join('') +
    '</table:table>'
  )
}

type Context = { used: Set<string>; tables: number }

function block(el: Element, ctx: Context): string {
  const tag = el.tagName
  const heading = /^H([1-6])$/.exec(tag)
  if (heading) {
    // The area is the first level; headings inside its text come below.
    const level = Math.min(4, Math.max(2, Number(heading[1]) - 1))
    return `<text:h text:style-name="Heading_20_${level}" text:outline-level="${level}">${runs(el, '', ctx.used)}</text:h>`
  }
  if (tag === 'P') return p('Standard', runs(el, '', ctx.used))
  if (tag === 'UL' || tag === 'OL') return list(el, ctx.used)
  if (tag === 'PRE') {
    return (el.textContent ?? '').split('\n').map((line) => p('Code', text(line))).join('')
  }
  if (tag === 'DL') {
    // Names on the left, what was written on the right.
    const rows = [...el.querySelectorAll('dt')].map(
      (dt) =>
        cell('NameCell', p('Name', runs(dt, '', ctx.used))) +
        cell('Cell', p('Value', text(dt.nextElementSibling?.textContent ?? ''))),
    )
    return table(`T${++ctx.tables}`, ['NameColumn', 'ValueColumn'], rows)
  }
  if (tag === 'TABLE') {
    const lines = [...el.querySelectorAll('tr')]
    const width = Math.max(1, ...lines.map((tr) => tr.children.length))
    const rows = lines.map((tr) =>
      [...tr.children]
        .map((c) => cell('Cell', p(c.tagName === 'TH' ? 'Name' : 'Value', runs(c, '', ctx.used))))
        .join(''),
    )
    return table(`T${++ctx.tables}`, Array<string>(width).fill('Column'), rows)
  }
  if (el.children.length === 0) {
    return el.textContent?.trim() ? p('Standard', runs(el, '', ctx.used)) : ''
  }
  return [...el.children].map((child) => block(child, ctx)).join('')
}

const NAMESPACES = [
  'office', 'style', 'text', 'table', 'meta',
].map((n) => `xmlns:${n}="urn:oasis:names:tc:opendocument:xmlns:${n}:1.0"`).join(' ') +
  ' xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"' +
  ' xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"' +
  ' xmlns:xlink="http://www.w3.org/1999/xlink"' +
  ' xmlns:dc="http://purl.org/dc/elements/1.1/"'

const xml = (root: string, body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><office:${root} ${NAMESPACES} office:version="1.3">${body}</office:${root}>`

const FONTS =
  '<office:font-face-decls>' +
  '<style:font-face style:name="Calibri" svg:font-family="Calibri"/>' +
  '<style:font-face style:name="Consolas" svg:font-family="Consolas" style:font-pitch="fixed"/>' +
  '</office:font-face-decls>'

const paragraphStyle = (name: string, paragraph: string, textProps: string, extra = '') =>
  `<style:style style:name="${name}" style:family="paragraph" style:parent-style-name="Standard"${extra}>` +
  `<style:paragraph-properties ${paragraph}/><style:text-properties ${textProps}/></style:style>`

const headingStyle = (level: number, size: number, color: string, top: string, rule = '') =>
  paragraphStyle(
    `Heading_20_${level}`,
    `fo:margin-top="${top}" fo:margin-bottom="0.21cm" fo:keep-with-next="always"${rule}`,
    `fo:font-size="${size}pt" fo:font-weight="bold" fo:color="${color}"`,
    ` style:display-name="Heading ${level}" style:default-outline-level="${level}" style:next-style-name="Standard"`,
  )

const listStyle = (name: string, level: (n: number) => string) =>
  `<text:list-style style:name="${name}">` +
  Array.from({ length: 6 }, (_, i) => level(i + 1)).join('') +
  '</text:list-style>'

const indent = (n: number) =>
  '<style:list-level-properties text:list-level-position-and-space-mode="label-alignment">' +
  `<style:list-level-label-alignment text:label-followed-by="listtab" fo:margin-left="${(n * 0.9).toFixed(1)}cm" fo:text-indent="-0.55cm"/>` +
  '</style:list-level-properties>'

const styles = () =>
  xml(
    'document-styles',
    FONTS +
      '<office:styles>' +
      '<style:style style:name="Standard" style:family="paragraph">' +
      '<style:paragraph-properties fo:margin-bottom="0.21cm" fo:line-height="115%"/>' +
      '<style:text-properties style:font-name="Calibri" fo:font-size="11pt" fo:color="#1b2420"/></style:style>' +
      paragraphStyle('Title', 'fo:margin-bottom="0.5cm"', 'fo:font-size="24pt" fo:font-weight="bold"') +
      paragraphStyle('Kicker', 'fo:margin-bottom="0.07cm"', 'fo:font-size="9pt" fo:color="#5e6b65" fo:text-transform="uppercase"') +
      paragraphStyle('Index', 'fo:margin-bottom="0.07cm"', 'fo:color="#24674a"') +
      headingStyle(1, 16, '#24674a', '0.85cm', ' fo:border-bottom="1pt solid #2f7d5b" fo:padding-bottom="0.1cm"') +
      headingStyle(2, 14, '#24674a', '0.56cm') +
      headingStyle(3, 13, '#1b2420', '0.49cm') +
      headingStyle(4, 11.5, '#1b2420', '0.35cm') +
      paragraphStyle('Item', 'fo:margin-bottom="0.07cm"', '') +
      paragraphStyle('Name', 'fo:margin-bottom="0cm"', 'fo:font-size="10pt" fo:font-weight="bold"') +
      paragraphStyle('Value', 'fo:margin-bottom="0cm"', 'fo:font-size="10pt"') +
      paragraphStyle('Code', 'fo:margin-bottom="0cm" fo:background-color="#f2f5f3"', 'style:font-name="Consolas" fo:font-size="9.5pt"') +
      paragraphStyle('Footer', 'fo:text-align="end"', 'fo:font-size="9pt" fo:color="#5e6b65"') +
      listStyle('Bullets', (n) => `<text:list-level-style-bullet text:level="${n}" text:bullet-char="•">${indent(n)}</text:list-level-style-bullet>`) +
      listStyle('Numbers', (n) => `<text:list-level-style-number text:level="${n}" style:num-format="1" style:num-suffix=".">${indent(n)}</text:list-level-style-number>`) +
      '</office:styles>' +
      '<office:automatic-styles><style:page-layout style:name="A4">' +
      '<style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin="2cm"/>' +
      '<style:footer-style><style:header-footer-properties fo:margin-top="0.5cm"/></style:footer-style>' +
      '</style:page-layout></office:automatic-styles>' +
      '<office:master-styles><style:master-page style:name="Standard" style:page-layout-name="A4">' +
      `<style:footer>${p('Footer', '<text:page-number text:select-page="current">1</text:page-number>')}</style:footer>` +
      '</style:master-page></office:master-styles>',
  )

const column = (name: string, width: string) =>
  `<style:style style:name="${name}" style:family="table-column"><style:table-column-properties style:column-width="${width}"/></style:style>`

const cellStyle = (name: string, fill: string) =>
  `<style:style style:name="${name}" style:family="table-cell"><style:table-cell-properties ` +
  `fo:padding="0.16cm" fo:border-top="0.5pt solid #d5ddd8" fo:border-bottom="0.5pt solid #d5ddd8" ${fill}/></style:style>`

function content(root: HTMLElement): string {
  const ctx: Context = { used: new Set(), tables: 0 }
  // Title block, clickable index, then one section per area.
  const header = root.querySelector('header')!
  const parts = [
    p('Kicker', text(header.querySelector('p')?.textContent ?? '')),
    p('Title', text(header.querySelector('h1')?.textContent ?? '')),
    ...[...root.querySelectorAll('nav a')].map((a) =>
      p('Index', link(a.getAttribute('href') ?? '', text(a.textContent ?? ''))),
    ),
    ...[...root.querySelectorAll(':scope > section')].map((section) => {
      const [heading, ...rest] = [...section.children]
      return (
        '<text:h text:style-name="Heading_20_1" text:outline-level="1">' +
        `<text:bookmark text:name="${escape(section.id)}"/>${text(heading.textContent ?? '')}</text:h>` +
        rest.map((el) => block(el, ctx)).join('')
      )
    }),
  ]
  const automatic =
    '<style:style style:name="Table" style:family="table"><style:table-properties style:width="17cm" table:align="margins"/></style:style>' +
    column('NameColumn', '4.8cm') +
    column('ValueColumn', '12.2cm') +
    column('Column', '3cm') +
    cellStyle('NameCell', 'fo:background-color="#f2f5f3"') +
    cellStyle('Cell', '') +
    [...ctx.used]
      .map(
        (marks) =>
          `<style:style style:name="T_${marks}" style:family="text"><style:text-properties ${[...marks].map((m) => PROPERTIES[m]).join(' ')}/></style:style>`,
      )
      .join('')
  return xml(
    'document-content',
    `${FONTS}<office:automatic-styles>${automatic}</office:automatic-styles>` +
      `<office:body><office:text>${parts.join('')}</office:text></office:body>`,
  )
}

export async function knowledgeOdt(root: HTMLElement, title: string): Promise<Blob> {
  // Loaded only when a document is asked for.
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  // The type comes first and is not compressed: that is how the file is recognised.
  zip.file('mimetype', MIME, { compression: 'STORE' })
  zip.file('content.xml', content(root))
  zip.file('styles.xml', styles())
  zip.file(
    'meta.xml',
    xml('document-meta', `<office:meta><dc:title>${escape(title)}</dc:title></office:meta>`),
  )
  const entry = (path: string, type: string) =>
    `<manifest:file-entry manifest:full-path="${path}" manifest:media-type="${type}"/>`
  zip.file(
    'META-INF/manifest.xml',
    '<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">' +
      entry('/', MIME) +
      ['content.xml', 'styles.xml', 'meta.xml'].map((f) => entry(f, 'text/xml')).join('') +
      '</manifest:manifest>',
    // No entry for the folder itself: it is not part of the document.
    { createFolders: false },
  )
  return zip.generateAsync({ type: 'blob', mimeType: MIME, compression: 'DEFLATE' })
}
