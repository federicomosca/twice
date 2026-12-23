import { tr } from './i18n/tr'
import { loadLanguagePref } from './languagePref'
import type { ProjectTypeId } from './projectTypes'

export type LabeledOption = {
  id: string
  label_en: string
  label_it: string
  /** Artifact optgroup (e.g. backend | frontend). */
  group?: string
}

export type PriorityOption = {
  value: 1 | 2 | 3
  label_en: string
  label_it: string
}

/**
 * Which item/tema dimensions the project UI shows.
 * Time tracker visibility is workspace settings (`show_time_tracking`);
 * project configs do not toggle it.
 */
export type ProjectDimensions = {
  status: boolean
  type: boolean
  priority: boolean
}

export type ProjectConfig = {
  dimensions: ProjectDimensions
  /** SAL tile DEV / UAT / PROD radios (former CRM behavior). */
  sal_phases: boolean
  /** Repository URL field on the project page. */
  show_repository: boolean
  stages: LabeledOption[]
  item_types: LabeledOption[]
  statuses: LabeledOption[]
  artifacts: LabeledOption[]
  priorities: PriorityOption[]
  /** Per-project overlay; undefined = inherit vault setting. */
  project_urls?: boolean
  project_local_paths?: boolean
  project_documents?: boolean
}

const SOFTWARE_STAGES: LabeledOption[] = [
  { id: 'sviluppo', label_en: 'Development', label_it: 'Sviluppo' },
  { id: 'collaudo', label_en: 'UAT', label_it: 'Collaudo' },
  { id: 'produzione', label_en: 'Production', label_it: 'Produzione' },
]

export const CANONICAL_STAGE_IDS = [
  'sviluppo',
  'collaudo',
  'produzione',
] as const

export type CanonicalStageId = (typeof CANONICAL_STAGE_IDS)[number]

const SOFTWARE_ITEM_TYPES: LabeledOption[] = [
  { id: 'bug_fix', label_en: 'Bug fix', label_it: 'Bug fix' },
  { id: 'cr', label_en: 'CR', label_it: 'CR' },
  { id: 'evo', label_en: 'Evolutiva', label_it: 'Evolutiva' },
]

export const CANONICAL_TYPE_IDS = ['bug_fix', 'cr', 'evo'] as const

export type CanonicalTypeId = (typeof CANONICAL_TYPE_IDS)[number]

const DEFAULT_STATUSES: LabeledOption[] = [
  { id: 'in_progress', label_en: 'In progress', label_it: 'In progress' },
  { id: 'todo', label_en: 'To do', label_it: 'To do' },
  { id: 'suspended', label_en: 'Suspended', label_it: 'Suspended' },
  { id: 'done', label_en: 'Done', label_it: 'Done' },
]

const SUPPORT_STATUSES: LabeledOption[] = [
  { id: 'todo', label_en: 'To do', label_it: 'Da fare' },
  { id: 'done', label_en: 'Done', label_it: 'Fatto' },
]

const DEFAULT_PRIORITIES: PriorityOption[] = [
  { value: 3, label_en: 'Low', label_it: 'Low' },
  { value: 2, label_en: 'Normal', label_it: 'Normal' },
  { value: 1, label_en: 'High', label_it: 'High' },
]

/** Canonical Tema stages — labels editable, ids fixed. */
export function canonicalStages(): LabeledOption[] {
  return SOFTWARE_STAGES.map((s) => ({ ...s }))
}

/** Canonical Tema/Item types — labels editable, ids fixed. */
export function canonicalItemTypes(): LabeledOption[] {
  return SOFTWARE_ITEM_TYPES.map((t) => ({ ...t }))
}

/** Canonical item statuses — labels editable, ids fixed, settings table order. */
export function canonicalItemStatuses(): LabeledOption[] {
  return DEFAULT_STATUSES.map((s) => ({ ...s }))
}

/** Canonical priorities — 3 (min) → 2 → 1 (max); labels editable. */
export function canonicalPriorities(): PriorityOption[] {
  return DEFAULT_PRIORITIES.map((p) => ({ ...p }))
}

/** Keep existing labels for canonical ids; drop extras; fill missing. */
export function pinLabeledOptions(
  existing: LabeledOption[],
  canonical: LabeledOption[],
): LabeledOption[] {
  const byId = new Map(existing.map((o) => [o.id, o]))
  return canonical.map((c) => {
    const prev = byId.get(c.id)
    if (!prev) return { ...c }
    return {
      ...c,
      label_en: prev.label_en || c.label_en,
      label_it: prev.label_it || prev.label_en || c.label_it,
      group: prev.group,
    }
  })
}

export function pinPriorities(existing: PriorityOption[]): PriorityOption[] {
  const canonical = canonicalPriorities()
  const byVal = new Map(existing.map((p) => [p.value, p]))
  return canonical.map((c) => {
    const prev = byVal.get(c.value)
    if (!prev) return { ...c }
    return {
      ...c,
      label_en: prev.label_en || c.label_en,
      label_it: prev.label_it || prev.label_en || c.label_it,
    }
  })
}

function dims(partial: Partial<ProjectDimensions> = {}): ProjectDimensions {
  return {
    status: partial.status ?? true,
    type: partial.type ?? true,
    priority: partial.priority ?? true,
  }
}

function base(partial: Partial<ProjectConfig>): ProjectConfig {
  return {
    dimensions: dims(partial.dimensions),
    sal_phases: partial.sal_phases ?? false,
    show_repository: partial.show_repository ?? false,
    stages: partial.stages ?? SOFTWARE_STAGES,
    item_types: partial.item_types ?? SOFTWARE_ITEM_TYPES,
    statuses: partial.statuses ?? DEFAULT_STATUSES,
    artifacts: partial.artifacts ?? [],
    priorities: partial.priorities ?? DEFAULT_PRIORITIES,
  }
}

/** Software development baseline = current Think→DEV→UAT(+prod) stack. */
export function softwareDevConfig(
  extras: Partial<ProjectConfig> = {},
): ProjectConfig {
  return base({
    ...extras,
    dimensions: dims({ ...extras.dimensions }),
    sal_phases: extras.sal_phases ?? true,
    show_repository: extras.show_repository ?? true,
    stages: extras.stages ?? SOFTWARE_STAGES,
    item_types: extras.item_types ?? SOFTWARE_ITEM_TYPES,
    statuses: extras.statuses ?? DEFAULT_STATUSES,
    artifacts: extras.artifacts ?? [],
    priorities: extras.priorities ?? DEFAULT_PRIORITIES,
  })
}

export function crmDeliveryConfig(): ProjectConfig {
  return softwareDevConfig({
    sal_phases: true,
    show_repository: true,
    artifacts: [],
  })
}

export function migrationConfig(): ProjectConfig {
  return base({
    stages: [
      { id: 'discovery', label_en: 'Discovery', label_it: 'Discovery' },
      { id: 'mapping', label_en: 'Mapping', label_it: 'Mapping' },
      { id: 'cutover', label_en: 'Cutover', label_it: 'Cutover' },
      { id: 'hypercare', label_en: 'Hypercare', label_it: 'Hypercare' },
    ],
    item_types: [
      { id: 'task', label_en: 'Task', label_it: 'Task' },
      { id: 'issue', label_en: 'Issue', label_it: 'Issue' },
      { id: 'risk', label_en: 'Risk', label_it: 'Rischio' },
      { id: 'analysis', label_en: 'Analysis', label_it: 'Analisi' },
    ],
    show_repository: true,
  })
}

export function integrationConfig(): ProjectConfig {
  return base({
    stages: [
      { id: 'design', label_en: 'Design', label_it: 'Design' },
      { id: 'build', label_en: 'Build', label_it: 'Build' },
      { id: 'test', label_en: 'Test', label_it: 'Test' },
      { id: 'go_live', label_en: 'Go-live', label_it: 'Go-live' },
    ],
    item_types: [
      { id: 'api', label_en: 'API', label_it: 'API' },
      { id: 'mapping', label_en: 'Mapping', label_it: 'Mapping' },
      { id: 'bug_fix', label_en: 'Bug fix', label_it: 'Bug fix' },
      { id: 'analysis', label_en: 'Analysis', label_it: 'Analisi' },
    ],
    show_repository: true,
  })
}

export function dataEtlConfig(): ProjectConfig {
  return base({
    stages: [
      { id: 'source', label_en: 'Source', label_it: 'Sorgente' },
      { id: 'transform', label_en: 'Transform', label_it: 'Transform' },
      { id: 'validate', label_en: 'Validate', label_it: 'Validazione' },
      { id: 'load', label_en: 'Load', label_it: 'Load' },
    ],
    item_types: [
      { id: 'pipeline', label_en: 'Pipeline', label_it: 'Pipeline' },
      { id: 'quality', label_en: 'Data quality', label_it: 'Qualità dati' },
      { id: 'bug_fix', label_en: 'Bug fix', label_it: 'Bug fix' },
      { id: 'analysis', label_en: 'Analysis', label_it: 'Analisi' },
    ],
    show_repository: true,
  })
}

export function infraDevopsConfig(): ProjectConfig {
  return base({
    stages: [
      { id: 'plan', label_en: 'Plan', label_it: 'Piano' },
      { id: 'provision', label_en: 'Provision', label_it: 'Provision' },
      { id: 'harden', label_en: 'Harden', label_it: 'Harden' },
      { id: 'operate', label_en: 'Operate', label_it: 'Operate' },
    ],
    item_types: [
      { id: 'infra', label_en: 'Infra', label_it: 'Infra' },
      { id: 'automation', label_en: 'Automation', label_it: 'Automazione' },
      { id: 'incident', label_en: 'Incident', label_it: 'Incidente' },
      { id: 'change', label_en: 'Change', label_it: 'Change' },
    ],
    show_repository: true,
  })
}

export function supportConfig(): ProjectConfig {
  return base({
    stages: [
      { id: 'intake', label_en: 'Intake', label_it: 'Intake' },
      { id: 'in_progress', label_en: 'In progress', label_it: 'In corso' },
      { id: 'waiting', label_en: 'Waiting', label_it: 'In attesa' },
      { id: 'resolved', label_en: 'Resolved', label_it: 'Risolto' },
    ],
    item_types: [
      { id: 'incident', label_en: 'Incident', label_it: 'Incidente' },
      { id: 'request', label_en: 'Request', label_it: 'Richiesta' },
      { id: 'change', label_en: 'Change', label_it: 'Change' },
    ],
    statuses: SUPPORT_STATUSES,
    dimensions: dims({ type: true, status: true, priority: true }),
  })
}

export function analysisConsultingConfig(): ProjectConfig {
  return base({
    stages: [
      { id: 'intake', label_en: 'Intake', label_it: 'Intake' },
      { id: 'analysis', label_en: 'Analysis', label_it: 'Analisi' },
      { id: 'proposal', label_en: 'Proposal', label_it: 'Proposta' },
      { id: 'handoff', label_en: 'Handoff', label_it: 'Handoff' },
    ],
    item_types: [
      { id: 'analysis', label_en: 'Analysis', label_it: 'Analisi' },
      { id: 'workshop', label_en: 'Workshop', label_it: 'Workshop' },
      { id: 'deliverable', label_en: 'Deliverable', label_it: 'Deliverable' },
    ],
  })
}

/** Former non-CRM (ISO): lighter stages, no artifacts / SAL phases. */
export function complianceConfig(): ProjectConfig {
  return base({
    stages: [
      { id: 'plan', label_en: 'Plan', label_it: 'Piano' },
      { id: 'evidence', label_en: 'Evidence', label_it: 'Evidenze' },
      { id: 'audit', label_en: 'Audit', label_it: 'Audit' },
      { id: 'certified', label_en: 'Certified', label_it: 'Certificato' },
    ],
    item_types: [
      { id: 'control', label_en: 'Control', label_it: 'Controllo' },
      { id: 'evidence', label_en: 'Evidence', label_it: 'Evidenza' },
      { id: 'finding', label_en: 'Finding', label_it: 'Finding' },
      { id: 'analysis', label_en: 'Analysis', label_it: 'Analisi' },
    ],
    sal_phases: false,
    show_repository: false,
  })
}

const BY_TYPE: Record<ProjectTypeId, () => ProjectConfig> = {
  software_dev: () => softwareDevConfig(),
  crm_delivery: () => crmDeliveryConfig(),
  migration: () => migrationConfig(),
  integration: () => integrationConfig(),
  data_etl: () => dataEtlConfig(),
  infra_devops: () => infraDevopsConfig(),
  support: () => supportConfig(),
  analysis_consulting: () => analysisConsultingConfig(),
  compliance: () => complianceConfig(),
}

export function defaultConfigForType(
  typeId: ProjectTypeId | string,
): ProjectConfig {
  const fn = BY_TYPE[typeId as ProjectTypeId]
  return fn ? fn() : softwareDevConfig()
}

export function optionLabel(
  opt: Pick<LabeledOption, 'label_en' | 'label_it'> | null | undefined,
  id?: string,
): string {
  if (!opt) return id ?? ''
  const { label_en: en, label_it: it } = opt
  if (loadLanguagePref() !== 'it') return en || it || id || ''
  // Several built-in options carry English in both fields: translate those.
  if (it && it !== en) return it
  // A data pipeline (ETL item type), not the Pipeline page.
  if (en === 'Pipeline') return en
  return (en && tr(en)) || id || ''
}

function asBool(v: unknown, fallback: boolean): boolean {
  if (typeof v === 'boolean') return v
  if (v === 0 || v === '0' || v === 'false') return false
  if (v === 1 || v === '1' || v === 'true') return true
  return fallback
}

function parseLabeledList(raw: unknown): LabeledOption[] {
  if (!Array.isArray(raw)) return []
  const out: LabeledOption[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const id = String(r.id ?? '').trim()
    if (!id) continue
    out.push({
      id,
      label_en: String(r.label_en ?? r.label ?? id),
      label_it: String(r.label_it ?? r.label_en ?? r.label ?? id),
      group: r.group == null ? undefined : String(r.group),
    })
  }
  return out
}

function parsePriorities(raw: unknown): PriorityOption[] {
  if (!Array.isArray(raw)) return DEFAULT_PRIORITIES
  const out: PriorityOption[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const value = Number(r.value)
    if (value !== 1 && value !== 2 && value !== 3) continue
    out.push({
      value,
      label_en: String(r.label_en ?? r.label ?? value),
      label_it: String(r.label_it ?? r.label_en ?? r.label ?? value),
    })
  }
  return pinPriorities(out.length ? out : DEFAULT_PRIORITIES)
}

/** Parse project config_json; fall back to type defaults when missing/invalid. */
export function parseProjectConfig(
  raw: unknown,
  typeId: ProjectTypeId | string = 'software_dev',
): ProjectConfig {
  const fallback = defaultConfigForType(typeId)
  let obj: Record<string, unknown> | null = null
  if (typeof raw === 'string') {
    const t = raw.trim()
    if (!t) return fallback
    try {
      obj = JSON.parse(t) as Record<string, unknown>
    } catch {
      return fallback
    }
  } else if (raw && typeof raw === 'object') {
    obj = raw as Record<string, unknown>
  } else {
    return fallback
  }

  const dimRaw =
    obj.dimensions && typeof obj.dimensions === 'object'
      ? (obj.dimensions as Record<string, unknown>)
      : {}

  const stages = parseLabeledList(obj.stages)
  const item_types = parseLabeledList(obj.item_types)
  const statuses = parseLabeledList(obj.statuses)
  const artifacts = parseLabeledList(obj.artifacts)

  return {
    dimensions: {
      status: asBool(dimRaw.status, fallback.dimensions.status),
      type: asBool(dimRaw.type, fallback.dimensions.type),
      priority: asBool(dimRaw.priority, fallback.dimensions.priority),
    },
    sal_phases: asBool(obj.sal_phases, fallback.sal_phases),
    show_repository: asBool(obj.show_repository, fallback.show_repository),
    stages: stages.length ? stages : fallback.stages,
    item_types: item_types.length ? item_types : fallback.item_types,
    statuses: statuses.length ? statuses : fallback.statuses,
    artifacts: artifacts.length ? artifacts : fallback.artifacts,
    priorities: parsePriorities(obj.priorities),
    project_urls:
      'project_urls' in obj ? asBool(obj.project_urls, true) : undefined,
    project_local_paths:
      'project_local_paths' in obj
        ? asBool(obj.project_local_paths, true)
        : undefined,
    project_documents:
      'project_documents' in obj
        ? asBool(obj.project_documents, true)
        : undefined,
  }
}

export function serializeProjectConfig(config: ProjectConfig): string {
  return JSON.stringify(config)
}

export function projectConfigFromProject(project: {
  project_type?: string | null
  config_json?: string | null
  /** @deprecated migrated away; used only as legacy fallback */
  crm?: boolean | null
}): ProjectConfig {
  const typeId = project.project_type || 'software_dev'
  if (project.config_json) {
    return parseProjectConfig(project.config_json, typeId)
  }
  // Pre-migration callers still holding crm
  if (project.crm === false) return complianceConfig()
  return defaultConfigForType(typeId)
}
