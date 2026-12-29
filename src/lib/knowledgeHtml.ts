/** The Knowledge of a project as the markup its document is made from. */
export type KnowledgeExport = {
  project: string
  heading: string
  date: string
  /** The filled fields of the sheet; none, and there is no sheet. */
  sheet: { title: string; rows: { label: string; value: string }[] }
  /** URLs, paths and document names, when asked for. */
  resources?: { title: string; rows: { label: string; value: string }[] }
  /** `html` is what the editor makes of the text of the area. */
  areas: { title: string; html: string }[]
}

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function buildKnowledgeHtml(m: KnowledgeExport): string {
  const table = (t?: KnowledgeExport['sheet']) =>
    t?.rows.length
      ? [{
          title: t.title,
          html: `<dl>${t.rows
            .map((r) => `<dt>${escape(r.label)}</dt><dd>${escape(r.value)}</dd>`)
            .join('')}</dl>`,
        }]
      : []
  const sections = [...table(m.sheet), ...table(m.resources), ...m.areas]
  // The index links to each section, so it can be followed.
  const index = sections
    .map((x, i) => `<li><a href="#area-${i + 1}">${escape(x.title)}</a></li>`)
    .join('')
  return [
    `<header><p>${escape(m.heading)} · ${escape(m.date)}</p><h1>${escape(m.project)}</h1></header>`,
    index ? `<nav><ol>${index}</ol></nav>` : '',
    ...sections.map(
      (x, i) => `<section id="area-${i + 1}"><h2>${escape(x.title)}</h2>${x.html}</section>`,
    ),
  ].join('\n')
}
