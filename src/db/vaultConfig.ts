/** The choices of the vault: names, sections shown, artifact tags. A project can have its own. */
import {
  parseProjectOverrides,
  parseVaultEntityConfig,
  uniqueTags,
  type VaultEntityConfig,
} from '../lib/vaultEntityConfig'
import { allRows, oneRow, write } from './rows'
import type { Project } from './types'

export function getVaultEntityConfig(): VaultEntityConfig {
  const saved = oneRow<{ json: string }>(
    `SELECT entity_config_json AS json FROM vault_settings WHERE id = 1`,
  )
  return parseVaultEntityConfig(saved?.json ?? '')
}

export function updateVaultEntityConfig(patch: Partial<VaultEntityConfig>): void {
  if (patch.project_documents !== undefined) {
    keepDocumentsShown(allRows(`SELECT id, config_json FROM projects`))
  }
  write(
    `INSERT INTO vault_settings (id, entity_config_json) VALUES (1, :json)
     ON CONFLICT(id) DO UPDATE SET entity_config_json = excluded.entity_config_json`,
    { json: JSON.stringify({ ...getVaultEntityConfig(), ...patch }) },
  )
}

export type HasChoices = Pick<Project, 'id' | 'config_json'>

/** The choices that apply to a project: its own, then those of the vault. */
export function getProjectConfig(project: HasChoices): VaultEntityConfig {
  return { ...getVaultEntityConfig(), ...parseProjectOverrides(project.config_json) }
}

/**
 * Called before these projects show or hide Documents: the Topics and Items
 * already there keep what they show now, as their own choice.
 */
export function keepDocumentsShown(projects: HasChoices[]): void {
  for (const project of projects) {
    const on = getProjectConfig(project).project_documents
    for (const table of ['topics', 'items']) {
      write(
        `UPDATE ${table} SET documents_on = :on WHERE project_id = :id AND documents_on IS NULL`,
        { on, id: project.id },
      )
    }
  }
}

/* ---------- Artifact tags ---------- */

/** Those of the settings, then those written on the Items. */
export function listArtifactTags(): string[] {
  const written = allRows<{ tag: string }>(
    `SELECT DISTINCT trim(crm_artifact) AS tag FROM items WHERE trim(crm_artifact) <> ''`,
  )
  return uniqueTags([...getVaultEntityConfig().artifact_tags, ...written.map((row) => row.tag)])
}

export function rememberArtifactTag(tag: string): void {
  const saved = getVaultEntityConfig().artifact_tags
  const artifact_tags = uniqueTags([...saved, tag])
  if (artifact_tags.length > saved.length) updateVaultEntityConfig({ artifact_tags })
}

export type ArtifactTagEdit = {
  /** The name it had; null if it is new. */
  origin: string | null
  label: string
}

/** Save the list of tags. A tag renamed or removed changes on its Items too. */
export function applyArtifactTagCatalog(rows: ArtifactTagEdit[]): string[] {
  const next = uniqueTags(rows.map((row) => row.label))
  for (const tag of listArtifactTags()) {
    const label = rows.find((row) => row.origin?.toLowerCase() === tag.toLowerCase())?.label.trim()
    if (label === tag) continue
    write(`UPDATE items SET crm_artifact = :label WHERE lower(trim(crm_artifact)) = lower(:tag)`, {
      tag,
      label: label || null,
    })
  }
  updateVaultEntityConfig({ artifact_tags: next })
  return next
}
