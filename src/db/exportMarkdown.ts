import { getAccount, getProject, listItemsForProject, listTemiForProject } from './queries'

function yamlEscape(value: string): string {
  if (/[:#\n"']/.test(value) || value.trim() !== value) {
    return JSON.stringify(value)
  }
  return value
}

function itemFrontmatter(item: {
  title: string
  status: string
  priority: number | string
  crm_artifact: string | null
  to_release?: boolean
  start_at: string | null
  end_at: string | null
  start_date: string | null
  end_date: string | null
  due_at: string | null
  projectName: string
}): string {
  const lines = [
    '---',
    `project: "[[_${item.projectName}]]"`,
    'tags:',
    `  - ${item.status}`,
    `priority: ${item.priority}`,
  ]
  if (item.crm_artifact) lines.push(`crm_artifact: ${item.crm_artifact}`)
  if (item.to_release) lines.push('to_release: true')
  lines.push(
    `start: ${item.start_at ?? ''}`,
    `end: ${item.end_at ?? ''}`,
    `start_date: ${item.start_date ?? ''}`,
    `end_date: ${item.end_date ?? ''}`,
    `due: ${item.due_at ?? ''}`,
    '---',
    '',
  )
  return lines.join('\n')
}

/** Export a project as Markdown (share / USB). */
export function exportProjectAsMarkdown(projectId: string): { filename: string; content: string } {
  const project = getProject(projectId)
  if (!project) throw new Error('Project not found')
  const account = project.account_id
    ? getAccount(project.account_id)
    : null
  const temi = listTemiForProject(projectId)
  const items = listItemsForProject(projectId)

  const parts: string[] = []

  parts.push(
    `<!-- TWICE export · project · ${new Date().toISOString()} -->`,
  )
  parts.push('')
  parts.push(`# _${project.name}`)
  parts.push('')
  parts.push('---')
  parts.push(`account: "[[${account?.name ?? ''}]]"`)
  if (project.gitlab_url) parts.push(`repository: ${yamlEscape(project.gitlab_url)}`)
  parts.push(`start: ${project.start_date ?? ''}`)
  parts.push(`end: ${project.end_date ?? ''}`)
  parts.push('---')
  parts.push('')
  parts.push('# Project')
  parts.push(project.summary || '_(no summary)_')
  parts.push('')
  parts.push('# activity')
  for (const [i, tema] of temi.entries()) {
    parts.push(`${i + 1}. [[${tema.title}]]`)
  }
  const loose = items.filter((it) => !it.tema_id)
  for (const [i, item] of loose.entries()) {
    parts.push(`${temi.length + i + 1}. [[${item.title}]]`)
  }
  parts.push('')
  parts.push('---')
  parts.push('')

  for (const tema of temi) {
    parts.push(`## Topic · ${tema.title}`)
    parts.push('')
    parts.push('---')
    parts.push(`project: "[[_${project.name}]]"`)
    parts.push('type: tema')
    parts.push(`stage: ${tema.stage ?? ''}`)
    if (tema.tema_type) parts.push(`tema_type: ${tema.tema_type}`)
    if (tema.start_date) parts.push(`start_date: ${tema.start_date}`)
    if (tema.end_date) parts.push(`end_date: ${tema.end_date}`)
    if (tema.due_at) parts.push(`due: ${tema.due_at}`)
    parts.push(`created_at: ${tema.created_at}`)
    parts.push('---')
    parts.push('')
    parts.push('# Note')
    parts.push(tema.notes || '')
    parts.push('')
    parts.push('# attività')
    const temaItems = items.filter((it) => it.tema_id === tema.id)
    for (const [i, item] of temaItems.entries()) {
      const mark = item.status === 'done' ? 'x' : ' '
      parts.push(`${i + 1}. [${mark}] [[${item.title}]]`)
    }
    parts.push('')
    for (const item of temaItems) {
      parts.push(`### ${item.title}`)
      parts.push('')
      parts.push(itemFrontmatter({ ...item, projectName: project.name }))
      parts.push(item.body || '')
      parts.push('')
    }
    parts.push('---')
    parts.push('')
  }

  if (loose.length) {
    parts.push('## Item a radice progetto')
    parts.push('')
    for (const item of loose) {
      parts.push(`### ${item.title}`)
      parts.push('')
      parts.push(itemFrontmatter({ ...item, projectName: project.name }))
      parts.push(item.body || '')
      parts.push('')
    }
  }

  const safe = project.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-')
  return {
    filename: `TWICE-${safe || 'progetto'}.md`,
    content: parts.join('\n'),
  }
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
