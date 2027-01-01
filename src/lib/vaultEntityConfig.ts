/**
 * The choices of a vault about its Projects, Topics and Items: the names of
 * stages, types, statuses and priorities, and which sections are shown. Kept as
 * JSON in `vault_settings.entity_config_json`; a project can override some
 * of them in `projects.config_json`.
 */
import { IT } from './i18n/it'
import { languagePref, type AppLanguage } from './appPrefs'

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
  /**
   * One stage and one type more, when they have a name: it is also what Topics and
   * Items save. Empty when there is none.
   */
  custom_stage: string
  custom_type: string
  /** Sections of the project page. */
  project_urls: boolean
  project_local_paths: boolean
  project_documents: boolean
  /** Choose the phase on the project's Progress tile. */
  progress_phases: boolean
  /** New Topics, and new Items without one, start off the team dashboard. */
  dashboard_hide_new: boolean
  /** The notes of new Topics and Items start on it. */
  dashboard_show_notes: boolean
}

/** What a project decides for itself. */
export const PROJECT_CHOICES = ['project_urls', 'project_local_paths', 'project_documents', 'progress_phases'] as const

/** In an older project some can be missing: they are as in the vault. */
export type ProjectOverrides = Partial<Record<(typeof PROJECT_CHOICES)[number], boolean>>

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
  custom_stage: '',
  custom_type: '',
  project_urls: true,
  project_local_paths: true,
  project_documents: true,
  progress_phases: true,
  dashboard_hide_new: false,
  dashboard_show_notes: false,
}

/** The names Twice gives: only these have a translation, not the user's own words. */
const BUILT_IN_NAMES = new Set(
  [...DEFAULTS.stages, ...DEFAULTS.item_types, ...DEFAULTS.statuses, ...DEFAULTS.priorities].map(
    (option) => option.label_en,
  ),
)

/** The name to show, in the language of the app or in another one. */
export function optionLabel(
  opt: Pick<LabeledOption, 'label_en' | 'label_it'> | null | undefined,
  id?: string,
  language: AppLanguage = languagePref.load(),
): string {
  if (!opt) return id ?? ''
  const { label_en: en, label_it: it } = opt
  if (language !== 'it') return en || it || id || ''
  // Several built-in options carry English in both fields: translate those.
  if (it && it !== en) return it
  return (BUILT_IN_NAMES.has(en) ? IT[en] : undefined) ?? (en || id || '')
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
export function uniqueTags(tags: unknown[]): string[] {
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
  const flag = (key: keyof VaultEntityConfig): boolean =>
    asBool(saved[key]) ?? (DEFAULTS[key] as boolean)
  const name = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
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
    custom_stage: name(saved.custom_stage),
    custom_type: name(saved.custom_type),
    project_urls: flag('project_urls'),
    project_local_paths: flag('project_local_paths'),
    project_documents: flag('project_documents'),
    progress_phases: flag('progress_phases'),
    dashboard_hide_new: flag('dashboard_hide_new'),
    dashboard_show_notes: flag('dashboard_show_notes'),
  }
}

/** Read what a project decides for itself (`projects.config_json`). */
export function parseProjectOverrides(text: string): ProjectOverrides {
  const saved = parseJsonObject(text)
  const own: ProjectOverrides = {}
  for (const key of PROJECT_CHOICES) {
    const choice = asBool(saved[key])
    if (choice !== undefined) own[key] = choice
  }
  return own
}
