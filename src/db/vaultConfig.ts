/** The choices of the vault and of each project: names, sections shown, artifact tags. */
import { tr } from '../lib/i18n/tr'
import {
  parseJsonObject,
  parseProjectOverrides,
  parseVaultEntityConfig,
  type VaultEntityConfig,
} from '../lib/vaultEntityConfig'
import { getDatabase, persistDatabase } from './client'
import { stampDocumentFlags } from './documents'
import { getProject, updateProject } from './projects'
import { allRows, oneRow } from './rows'
import type { Project } from './types'

/** The choices that apply to a project: its own, then those of the vault. */
export function getProjectConfig(project: Project): VaultEntityConfig {
  const vault = getVaultEntityConfig()
  const own = parseProjectOverrides(project.config_json)
  return {
    ...vault,
    project_urls: own.project_urls ?? vault.project_urls,
    project_local_paths: own.project_local_paths ?? vault.project_local_paths,
    project_documents: own.project_documents ?? vault.project_documents,
    progress_phases: own.progress_phases ?? vault.progress_phases,
  }
}

export type ProjectSectionKey =
  | 'project_urls'
  | 'project_local_paths'
  | 'project_documents'

/** Saved entries that turning a section off would hide, Topics and Items included. */
export function countProjectSectionData(
  projectId: string,
  key: ProjectSectionKey,
): number {
  const params = { ':id': projectId }
  if (key === 'project_documents') {
    return Number(
      oneRow(
        `SELECT COUNT(*) AS n FROM project_documents WHERE project_id = :id`,
        params,
      )?.n ?? 0,
    )
  }
  return Number(
    oneRow(
      `SELECT COUNT(*) AS n FROM entity_links
       WHERE link_kind = :lk AND (
         (owner_kind = 'project' AND owner_id = :id)
         OR (owner_kind = 'topic' AND owner_id IN (SELECT id FROM topics WHERE project_id = :id))
         OR (owner_kind = 'item' AND owner_id IN (SELECT id FROM items WHERE project_id = :id))
       )`,
      { ...params, ':lk': key === 'project_urls' ? 'url' : 'path' },
    )?.n ?? 0,
  )
}

/** The vault switches that hide data when they are turned off. */
export type HidingSwitch = ProjectSectionKey | 'topic_due_dates' | 'topic_priority'

/** What turning a vault switch off would hide. Projects with their own choice keep it. */
export function countVaultSwitchData(key: HidingSwitch): number {
  if (key === 'topic_due_dates' || key === 'topic_priority') {
    const where =
      key === 'topic_due_dates'
        ? `COALESCE(start_date, end_date, due_at) IS NOT NULL`
        : `priority <> 2`
    return Number(
      oneRow(`SELECT COUNT(*) AS n FROM topics WHERE ${where}`, {})?.n ?? 0,
    )
  }
  return allRows(`SELECT id, config_json FROM projects`)
    .filter((r) => parseProjectOverrides(String(r.config_json))[key] === undefined)
    .reduce((n, r) => n + countProjectSectionData(String(r.id), key), 0)
}

/** Per-project URLs / Local paths / Documents overlays (vault defaults otherwise). */
export function updateProjectSectionFlags(
  projectId: string,
  patch: Partial<Record<ProjectSectionKey, boolean>>,
): Project {
  const project = getProject(projectId)
  if (!project) throw new Error(tr('Project not found'))
  const { project_urls, project_local_paths, project_documents } =
    getProjectConfig(project)
  stampDocumentFlags({ projectId })
  return updateProject(projectId, {
    config_json: JSON.stringify({
      ...parseJsonObject(project.config_json),
      project_urls,
      project_local_paths,
      project_documents,
      ...patch,
    }),
  })
}

/** The choices of the open vault. */
export function getVaultEntityConfig(): VaultEntityConfig {
  const row = oneRow(
    `SELECT entity_config_json FROM vault_settings WHERE id = 1`,
    {},
  )
  return parseVaultEntityConfig(String(row?.entity_config_json ?? ''))
}

export function updateVaultEntityConfig(
  patch: Partial<VaultEntityConfig>,
): void {
  stampDocumentFlags()
  getDatabase().run(
    `INSERT INTO vault_settings (id, entity_config_json) VALUES (1, :config)
     ON CONFLICT(id) DO UPDATE SET entity_config_json = excluded.entity_config_json`,
    { ':config': JSON.stringify({ ...getVaultEntityConfig(), ...patch }) },
  )
  persistDatabase()
}

export function listArtifactTags(): string[] {
  const fromConfig = getVaultEntityConfig().artifact_tags
  const seen = new Set(fromConfig.map((t) => t.toLowerCase()))
  const out = [...fromConfig]
  for (const row of allRows(
    `SELECT DISTINCT crm_artifact AS t FROM items
     WHERE crm_artifact IS NOT NULL AND TRIM(crm_artifact) != ''`,
  )) {
    const t = String(row.t ?? '').trim()
    if (!t) continue
    const key = t.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(t)
  }
  return out
}

export function rememberArtifactTag(tag: string): void {
  const t = tag.trim()
  if (!t) return
  const current = getVaultEntityConfig()
  if (current.artifact_tags.some((x) => x.toLowerCase() === t.toLowerCase())) {
    return
  }
  updateVaultEntityConfig({
    artifact_tags: [...current.artifact_tags, t],
  })
}

export type ArtifactTagEdit = {
  /** Original catalog value when loaded; null if newly added. */
  origin: string | null
  label: string
}

/** Save vault artifact tags; rename/remove matching item values. */
export function applyArtifactTagCatalog(rows: ArtifactTagEdit[]): string[] {
  const previous = listArtifactTags()
  const next: string[] = []
  const seen = new Set<string>()
  const originToNew = new Map<string, string | null>()
  for (const t of previous) {
    originToNew.set(t.toLowerCase(), null)
  }
  for (const row of rows) {
    const label = row.label.trim()
    if (!label) continue
    const key = label.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    next.push(label)
    if (row.origin) originToNew.set(row.origin.toLowerCase(), label)
  }
  const db = getDatabase()
  for (const [originKey, newLabel] of originToNew) {
    if (newLabel && newLabel.toLowerCase() === originKey) continue
    if (newLabel) {
      db.run(
        `UPDATE items SET crm_artifact = :n WHERE lower(trim(crm_artifact)) = :o`,
        { ':n': newLabel, ':o': originKey },
      )
    } else {
      db.run(
        `UPDATE items SET crm_artifact = NULL WHERE lower(trim(crm_artifact)) = :o`,
        { ':o': originKey },
      )
    }
  }
  persistDatabase()
  updateVaultEntityConfig({ artifact_tags: next })
  return next
}
