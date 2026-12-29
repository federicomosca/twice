/**
 * Templates of Knowledge: the names of the properties and of the areas, plus
 * any starting text written for an area in the settings.
 */
import { v4 as uuid } from 'uuid'
import { getDatabase, persistDatabase } from './client'
import { createKnowledgeField, createKnowledgePage } from './knowledge'
import { allRows } from './rows'

export type TemplateContent = {
  properties: string[]
  areas: { title: string; body: string }[]
}

export type KnowledgeTemplate = { id: string; name: string; content: TemplateContent }

function parse(json: string): TemplateContent {
  try {
    const content = JSON.parse(json) as Partial<TemplateContent>
    return { properties: content.properties ?? [], areas: content.areas ?? [] }
  } catch {
    return { properties: [], areas: [] }
  }
}

export function listKnowledgeTemplates(): KnowledgeTemplate[] {
  return allRows(`SELECT * FROM knowledge_templates ORDER BY name COLLATE NOCASE`).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    content: parse(String(r.content)),
  }))
}

export function createKnowledgeTemplate(
  name: string,
  content: TemplateContent = { properties: [], areas: [] },
): string {
  const id = uuid()
  getDatabase().run(`INSERT INTO knowledge_templates (id, name, content) VALUES (:id, :name, :content)`, {
    ':id': id,
    ':name': name,
    ':content': JSON.stringify(content),
  })
  persistDatabase()
  return id
}

export function updateKnowledgeTemplate(
  id: string,
  patch: { name?: string; content?: TemplateContent },
): void {
  getDatabase().run(
    `UPDATE knowledge_templates SET name = COALESCE(:name, name), content = COALESCE(:content, content)
     WHERE id = :id`,
    {
      ':id': id,
      ':name': patch.name ?? null,
      ':content': patch.content ? JSON.stringify(patch.content) : null,
    },
  )
  persistDatabase()
}

export function deleteKnowledgeTemplate(id: string): void {
  getDatabase().run(`DELETE FROM knowledge_templates WHERE id = :id`, { ':id': id })
  persistDatabase()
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
