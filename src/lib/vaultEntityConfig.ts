/**
 * The choices of a vault about its Projects, Topics and Items: the names of
 * stages, types, statuses and priorities, and which sections are shown. Kept as
 * JSON in `vault_settings.entity_config_json`; a project can override some
 * of them in `projects.config_json`.
 */
import { tr } from './i18n/tr'
import { languagePref } from './appPrefs'

export type LabeledOption = {
  id: string
  label_en: string
  label_it: string
}

export type PriorityOption = {
  value: 1 | 2 | 3
  label_en: string
  label_it: string
}

export type VaultEntityConfig = {
  /** Stages of Topics and Items. */
  stages: LabeledOption[]
  /** Types of Topics and Items. */
  item_types: LabeledOption[]
  statuses: LabeledOption[]
  /** From the lowest (3) to the highest (1). */
  priorities: PriorityOption[]
  /** Artifact names offered while typing. */
  artifact_tags: string[]
  /** Show Topic start + due dates, also on the Calendar. */
  topic_due_dates: boolean
  /** Show Topic priority; new Items inherit it. */
  topic_priority: boolean
  /** Offer the free-text “Custom” stage / type. */
  topic_custom_stage: boolean
  topic_custom_type: boolean
  item_custom_stage: boolean
  item_custom_type: boolean
  /** Sections of the project page. */
  project_urls: boolean
  project_local_paths: boolean
  project_documents: boolean
  /** Choose the phase on the project's Progress tile. */
  progress_phases: boolean
}

/** What a project can decide for itself; undefined = as the vault. */
export type ProjectOverrides = Partial<
  Pick<
    VaultEntityConfig,
    'project_urls' | 'project_local_paths' | 'project_documents' | 'progress_phases'
  >
>

const DEFAULTS: VaultEntityConfig = {
  stages: [
    { id: 'development', label_en: 'Development', label_it: 'Sviluppo' },
    { id: 'testing', label_en: 'UAT', label_it: 'Collaudo' },
    { id: 'production', label_en: 'Production', label_it: 'Produzione' },
  ],
  item_types: [
    { id: 'bug_fix', label_en: 'Bug fix', label_it: 'Bug fix' },
    { id: 'cr', label_en: 'CR', label_it: 'CR' },
    { id: 'evo', label_en: 'Evolutiva', label_it: 'Evolutiva' },
  ],
  statuses: [
    { id: 'in_progress', label_en: 'In progress', label_it: 'In progress' },
    { id: 'todo', label_en: 'To do', label_it: 'To do' },
    { id: 'suspended', label_en: 'Suspended', label_it: 'Suspended' },
    { id: 'done', label_en: 'Done', label_it: 'Done' },
  ],
  priorities: [
    { value: 3, label_en: 'Low', label_it: 'Low' },
    { value: 2, label_en: 'Normal', label_it: 'Normal' },
    { value: 1, label_en: 'High', label_it: 'High' },
  ],
  artifact_tags: [],
  topic_due_dates: true,
  topic_priority: true,
  topic_custom_stage: false,
  topic_custom_type: false,
  item_custom_stage: false,
  item_custom_type: false,
  project_urls: true,
  project_local_paths: true,
  project_documents: true,
  progress_phases: true,
}

export function defaultVaultEntityConfig(): VaultEntityConfig {
  return structuredClone(DEFAULTS)
}

/** The name to show, in the language of the app. */
export function optionLabel(
  opt: Pick<LabeledOption, 'label_en' | 'label_it'> | null | undefined,
  id?: string,
): string {
  if (!opt) return id ?? ''
  const { label_en: en, label_it: it } = opt
  if (languagePref.load() !== 'it') return en || it || id || ''
  // Several built-in options carry English in both fields: translate those.
  if (it && it !== en) return it
  // A name given by the user, not the Pipeline page.
  if (en === 'Pipeline') return en
  return (en && tr(en)) || id || ''
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The object in a JSON text; empty when there is none. */
export function parseJsonObject(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text)
    return isObject(value) ? value : {}
  } catch {
    return {}
  }
}

function asBool(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

/**
 * The fixed options with the names in `saved`. Options are recognised by `key`;
 * unknown ones, from older versions, are left out.
 */
function withSavedLabels<T extends LabeledOption | PriorityOption>(
  options: T[],
  saved: unknown,
  key: keyof T,
): T[] {
  const rows = Array.isArray(saved) ? saved.filter(isObject) : []
  return options.map((option) => {
    const row = rows.find((r) => r[key as string] === option[key])
    const en = String(row?.label_en || option.label_en)
    return {
      ...option,
      label_en: en,
      label_it: String(row?.label_it || row?.label_en || option.label_it),
    }
  })
}

/** Trimmed, without repetitions (case does not count). */
function uniqueTags(tags: unknown[]): string[] {
  const byKey = new Map<string, string>()
  for (const tag of tags) {
    const text = String(tag ?? '').trim()
    if (text && !byKey.has(text.toLowerCase())) byKey.set(text.toLowerCase(), text)
  }
  return [...byKey.values()]
}

/** Read the stored JSON; what is missing or wrong takes the default. */
export function parseVaultEntityConfig(text: string): VaultEntityConfig {
  const saved = parseJsonObject(text)
  const flag = (key: keyof VaultEntityConfig, older?: string): boolean =>
    asBool(saved[key]) ?? asBool(older && saved[older]) ?? (DEFAULTS[key] as boolean)
  const list = (value: unknown) => (Array.isArray(value) ? value : [])
  const tags = uniqueTags(list(saved.artifact_tags))
  return {
    stages: withSavedLabels(DEFAULTS.stages, saved.stages, 'id'),
    item_types: withSavedLabels(DEFAULTS.item_types, saved.item_types, 'id'),
    statuses: withSavedLabels(DEFAULTS.statuses, saved.statuses, 'id'),
    priorities: withSavedLabels(DEFAULTS.priorities, saved.priorities, 'value'),
    // Older versions had a list of artifacts, each with its id.
    artifact_tags: tags.length
      ? tags
      : uniqueTags(list(saved.artifacts).filter(isObject).map((a) => a.id)),
    topic_due_dates: flag('topic_due_dates'),
    topic_priority: flag('topic_priority'),
    // `custom_stage` / `custom_type` were one switch for Topics and Items.
    topic_custom_stage: flag('topic_custom_stage', 'custom_stage'),
    topic_custom_type: flag('topic_custom_type', 'custom_type'),
    item_custom_stage: flag('item_custom_stage', 'custom_stage'),
    item_custom_type: flag('item_custom_type', 'custom_type'),
    project_urls: flag('project_urls'),
    project_local_paths: flag('project_local_paths'),
    project_documents: flag('project_documents'),
    progress_phases: flag('progress_phases'),
  }
}

/** Read what a project decides for itself (`projects.config_json`). */
export function parseProjectOverrides(text: string): ProjectOverrides {
  const saved = parseJsonObject(text)
  return {
    project_urls: asBool(saved.project_urls),
    project_local_paths: asBool(saved.project_local_paths),
    project_documents: asBool(saved.project_documents),
    progress_phases: asBool(saved.progress_phases),
  }
}
