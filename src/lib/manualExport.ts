import { Editor } from '@tiptap/core'
import { listManualFields, listManualPages, listPageTopics } from '../db/manual'
import { isDesktopApp, saveExportBytes } from '../db/desktopStore'
import type { Project } from '../db/types'
import { entityLabel } from './editor/entityLink'
import { markdownExtensions } from './editor/markdownExtensions'
import { formatDate, formatLocalDay } from './formatDate'
import { tr } from './i18n/tr'
import { listProjectResources } from '../db/resources'
import { manualOdt } from './manualOdt'
import { buildManualHtml } from './manualHtml'

/** The HTML of a text as the editor reads it; links into the app become names. */
function toHtml(markdown: string): string {
  const editor = new Editor({
    extensions: markdownExtensions(),
    content: markdown,
    contentType: 'markdown',
  })
  const box = document.createElement('div')
  box.innerHTML = editor.getHTML()
  editor.destroy()
  for (const link of box.querySelectorAll<HTMLElement>('span[data-entity]')) {
    link.textContent = entityLabel({
      kind: link.dataset.entity,
      id: link.dataset.id,
      label: link.textContent,
    })
  }
  // The title of the area is the h2 of the page: headings of the text go below it.
  for (const heading of box.querySelectorAll('h1, h2, h3, h4, h5')) {
    const lower = document.createElement(`h${Math.max(3, Number(heading.tagName[1]) + 1)}`)
    lower.append(...heading.childNodes)
    heading.replaceWith(lower)
  }
  return box.innerHTML
}

function topicsLine(pageId: string): string {
  const titles = listPageTopics(pageId).map((t) => t.title)
  if (titles.length === 0) return ''
  const line = document.createElement('p')
  line.textContent = `${tr('Topic')}: ${titles.join(', ')}`
  return line.outerHTML
}

/** Addresses and paths in full; of a document, only its name. */
function resourceRows(projectId: string): { label: string; value: string }[] {
  const names = { url: tr('URL'), path: tr('Path'), doc: tr('Document') }
  return listProjectResources(projectId)
    .filter((r) => r.value.trim())
    .map((r) => ({
      label: r.title.trim() || names[r.kind],
      value: r.owner === 'project' ? r.value : `${r.value}\n(${r.owner_title})`,
    }))
}

/** The pages of the Knowledge, as markup to turn into a document. */
function manualPages(project: Project, withResources: boolean): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = buildManualHtml({
    project: project.name,
    heading: tr('Knowledge'),
    date: formatDate(formatLocalDay()),
    sheet: {
      title: tr('Properties'),
      rows: listManualFields(project.id)
        .filter((f) => f.value.trim())
        .map((f) => ({ label: f.name, value: f.value })),
    },
    resources: {
      title: tr('Resources'),
      rows: withResources ? resourceRows(project.id) : [],
    },
    areas: listManualPages(project.id).map((p) => ({
      title: p.title,
      html: topicsLine(p.id) + toHtml(p.body),
    })),
  })
  return root
}

function fileName(project: Project, extension: string): string {
  const safe = project.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'project'
  return `${safe} - ${tr('Knowledge')} ${formatLocalDay()}.${extension}`
}

/** Save the Knowledge as an OpenDocument text; returns where, or the file name. */
export async function exportManualDocument(project: Project, withResources = false): Promise<string> {
  const name = fileName(project, 'odt')
  const file = await manualOdt(manualPages(project, withResources), `${project.name} – ${tr('Knowledge')}`)
  if (isDesktopApp()) {
    const path = await saveExportBytes(name, new Uint8Array(await file.arrayBuffer()))
    return path
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
  return name
}
