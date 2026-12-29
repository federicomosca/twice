/** The choices of the vault: names, sections shown, artifact tags. A project can have its own. */
import {
  parseJsonObject,
  parseProjectOverrides,
  parseVaultEntityConfig,
  PROJECT_CHOICES,
  uniqueTags,
  type LabeledOption,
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
  if (PROJECT_CHOICES.some((key) => patch[key] !== undefined)) keepChoicesOfProjects()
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

/** What a project shows with this config, to write in it as its own choice. */
export const projectChoices = (config: VaultEntityConfig) =>
  Object.fromEntries(PROJECT_CHOICES.map((key) => [key, config[key]]))

/** The vault decides for new projects only: those already there keep what they show now. */
function keepChoicesOfProjects(): void {
  for (const project of allRows<HasChoices>(`SELECT id, config_json FROM projects`)) {
    write(`UPDATE projects SET config_json = :json WHERE id = :id`, {
      id: project.id,
      json: JSON.stringify({
        ...parseJsonObject(project.config_json),
        ...projectChoices(getProjectConfig(project)),
      }),
    })
  }
}

/* ---------- The custom stage and type ---------- */

type Property = 'stage' | 'type'

const WRITTEN_IN = { stage: ['stage', 'stage'], type: ['topic_type', 'item_type'] } as const

const builtIn = (config: VaultEntityConfig, property: Property) =>
  property === 'stage' ? config.stages : config.item_types

/** What to choose from: with the custom one when it has a name, and in any case the one in use. */
export function optionsFor(property: Property, value: string | null): LabeledOption[] {
  const config = getVaultEntityConfig()
  const options = builtIn(config, property)
  const names = new Set([config[`custom_${property}`], value])
  const custom = [...names].flatMap((name) =>
    name && !options.some((option) => option.id === name)
      ? { id: name, label_en: name, label_it: name }
      : [],
  )
  return [...options, ...custom]
}

/** Save the name of the custom one: the Topics and Items that have it follow. Empty turns it off. */
export function renameCustom(property: Property, text: string): void {
  const before = getVaultEntityConfig()[`custom_${property}`] ?? ''
  const name = text.trim()
  if (name === before) return
  updateVaultEntityConfig({ [`custom_${property}`]: name })
  if (!name || !before) return
  const [ofTopics, ofItems] = WRITTEN_IN[property]
  write(`UPDATE topics SET ${ofTopics} = :name WHERE ${ofTopics} = :before`, { name, before })
  write(`UPDATE items SET ${ofItems} = :name WHERE ${ofItems} = :before`, { name, before })
}

/** Up to 3.4.0 one wrote the name on each Topic and Item: the most used becomes the name. */
export function findCustomNames(): void {
  const config = getVaultEntityConfig()
  for (const property of ['stage', 'type'] as const) {
    if (config[`custom_${property}`] !== null) continue
    const [ofTopics, ofItems] = WRITTEN_IN[property]
    const written = allRows<{ name: string }>(
      `SELECT name FROM (SELECT ${ofTopics} AS name FROM topics UNION ALL SELECT ${ofItems} FROM items)
       WHERE name <> '' GROUP BY name ORDER BY count(*) DESC`,
    ).map((row) => row.name)
    // An older version wrote “mixed” on some Topics: it stands for no type.
    const known = ['mixed', ...builtIn(config, property).map((option) => option.id)]
    const name = written.find((n) => !known.includes(n))
    if (name) updateVaultEntityConfig({ [`custom_${property}`]: name })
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
