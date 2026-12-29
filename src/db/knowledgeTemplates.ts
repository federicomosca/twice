/**
 * Templates of Knowledge: the names of the properties and of the areas, plus
 * any starting text written for an area in the settings.
 */
import { createKnowledgeField, createKnowledgePage } from './knowledge'
import { allRows, deleteRow, insertRow, updateRow } from './rows'

export type TemplateContent = {
  properties: string[]
  areas: { title: string; body: string }[]
}

export type KnowledgeTemplate = { id: string; name: string; content: TemplateContent }

function parse(json: string): TemplateContent {
  try {
    return { properties: [], areas: [], ...(JSON.parse(json) as Partial<TemplateContent>) }
  } catch {
    return { properties: [], areas: [] }
  }
}

export function listKnowledgeTemplates(): KnowledgeTemplate[] {
  return allRows<{ id: string; name: string; content: string }>(
    `SELECT * FROM knowledge_templates ORDER BY name COLLATE NOCASE`,
  ).map((row) => ({ ...row, content: parse(row.content) }))
}

export function createKnowledgeTemplate(
  name: string,
  content: TemplateContent = { properties: [], areas: [] },
): string {
  return insertRow('knowledge_templates', { name, content: JSON.stringify(content) })
}

export function updateKnowledgeTemplate(
  id: string,
  { name, content }: { name?: string; content?: TemplateContent },
): void {
  updateRow('knowledge_templates', id, { name, content: content && JSON.stringify(content) })
}

export function deleteKnowledgeTemplate(id: string): void {
  deleteRow('knowledge_templates', id)
}

/**
 * Keep the chosen property names and area titles as a template, without what is
 * written in them. The same name is replaced, but an area keeps the starting
 * text the template already gave it.
 */
export function saveAsTemplate(name: string, chosen: { properties: string[]; areas: string[] }): void {
  const same = listKnowledgeTemplates().find(
    (t) => t.name.toLowerCase() === name.trim().toLowerCase(),
  )
  const content: TemplateContent = {
    properties: chosen.properties.map((p) => p.trim()).filter(Boolean),
    areas: chosen.areas.map((title) => ({
      title,
      body: same?.content.areas.find((a) => a.title === title)?.body ?? '',
    })),
  }
  if (same) updateKnowledgeTemplate(same.id, { content })
  else createKnowledgeTemplate(name.trim(), content)
}

export function applyTemplate(projectId: string, templateId: string): void {
  const template = listKnowledgeTemplates().find((t) => t.id === templateId)
  if (!template) return
  for (const name of template.content.properties) {
    if (name.trim()) createKnowledgeField(projectId, name.trim())
  }
  for (const area of template.content.areas) {
    createKnowledgePage(projectId, area.title, area.body)
  }
}
