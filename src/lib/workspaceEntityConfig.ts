import {
  canonicalItemStatuses,
  canonicalItemTypes,
  canonicalStages,
  parseProjectConfig,
  pinLabeledOptions,
  pinPriorities,
  softwareDevConfig,
  type LabeledOption,
  type PriorityOption,
  type ProjectConfig,
} from './projectConfig'

/**
 * Workspace-scoped entity config (replaces per-project Templates).
 * Stages/types live on Tema; statuses on Item; Project has section toggles.
 */
export type WorkspaceEntityConfig = {
  stages: LabeledOption[]
  /** Tema / item types — never includes Mixed. */
  item_types: LabeledOption[]
  statuses: LabeledOption[]
  priorities: PriorityOption[]
  /** Legacy picklist (unused in UI; kept for old JSON). */
  artifact_categories: LabeledOption[]
  artifacts: LabeledOption[]
  /** Vault-wide artifact tags for autocomplete. */
  artifact_tags: string[]
  /** Show Tema start + due date fields + Calendar markers. */
  tema_due_dates: boolean
  /** Show Tema priority; new items inherit it (still editable). */
  tema_priority: boolean
  /** Offer the free-text “Custom” stage / type, separately for Temi and items. */
  tema_custom_stage: boolean
  tema_custom_type: boolean
  item_custom_stage: boolean
  item_custom_type: boolean
  /** Keep core features only: the additional ones are switched off and hidden. */
  core_only: boolean
  /** Project page: URLs section. */
  project_urls: boolean
  /** Project page: Local paths section. */
  project_local_paths: boolean
  /** Project page: Documents section. */
  project_documents: boolean
  dimensions: ProjectConfig['dimensions']
  sal_phases: boolean
  show_repository: boolean
}

export function defaultWorkspaceEntityConfig(): WorkspaceEntityConfig {
  const base = softwareDevConfig()
  return {
    stages: base.stages,
    item_types: base.item_types,
    statuses: base.statuses,
    priorities: base.priorities,
    artifact_categories: [],
    artifacts: [],
    artifact_tags: [],
    tema_due_dates: true,
    tema_priority: true,
    tema_custom_stage: false,
    tema_custom_type: false,
    item_custom_stage: false,
    item_custom_type: false,
    core_only: false,
    project_urls: true,
    project_local_paths: true,
    project_documents: true,
    dimensions: {
      ...base.dimensions,
      type: true,
      status: true,
      priority: true,
    },
    sal_phases: base.sal_phases,
    show_repository: base.show_repository,
  }
}

function asBool(v: unknown, fallback: boolean): boolean {
  if (typeof v === 'boolean') return v
  if (v === 0 || v === '0' || v === 'false') return false
  if (v === 1 || v === '1' || v === 'true') return true
  return fallback
}

/** Parse workspace entity_config_json; fall back to software-dev defaults. */
export function parseWorkspaceEntityConfig(
  raw: unknown,
): WorkspaceEntityConfig {
  const fallback = defaultWorkspaceEntityConfig()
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

  // Reuse project-config parser for lists/dims, then layer Tema / Project flags.
  const asProject = parseProjectConfig(obj, 'software_dev')
  const catsRaw = obj.artifact_categories
  let artifact_categories = fallback.artifact_categories
  if (Array.isArray(catsRaw)) {
    const parsed: LabeledOption[] = []
    for (const row of catsRaw) {
      if (!row || typeof row !== 'object') continue
      const r = row as Record<string, unknown>
      const id = String(r.id ?? '').trim()
      if (!id) continue
      parsed.push({
        id,
        label_en: String(r.label_en ?? r.label ?? id),
        label_it: String(r.label_it ?? r.label_en ?? r.label ?? id),
      })
    }
    if (parsed.length) artifact_categories = parsed
  } else {
    // Derive categories from artifact.group when not stored yet.
    const seen = new Set<string>()
    const derived: LabeledOption[] = []
    for (const a of asProject.artifacts) {
      const gid = (a.group || '').trim()
      if (!gid || seen.has(gid)) continue
      seen.add(gid)
      const known = fallback.artifact_categories.find((c) => c.id === gid)
      derived.push(
        known ?? {
          id: gid,
          label_en: gid.charAt(0).toUpperCase() + gid.slice(1),
          label_it: gid.charAt(0).toUpperCase() + gid.slice(1),
        },
      )
    }
    if (derived.length) artifact_categories = derived
  }

  const tagsRaw = obj.artifact_tags
  const artifact_tags: string[] = []
  const seenTags = new Set<string>()
  const pushTag = (raw: string) => {
    const t = raw.trim()
    if (!t) return
    const key = t.toLowerCase()
    if (seenTags.has(key)) return
    seenTags.add(key)
    artifact_tags.push(t)
  }
  if (Array.isArray(tagsRaw)) {
    for (const row of tagsRaw) pushTag(String(row ?? ''))
  }
  if (!artifact_tags.length) {
    for (const a of asProject.artifacts) pushTag(a.id)
  }

  return {
    stages: pinLabeledOptions(asProject.stages, canonicalStages()),
    item_types: pinLabeledOptions(
      asProject.item_types.filter((t) => t.id !== 'mixed'),
      canonicalItemTypes(),
    ),
    statuses: pinLabeledOptions(asProject.statuses, canonicalItemStatuses()),
    priorities: pinPriorities(asProject.priorities),
    artifact_categories,
    artifacts: [],
    artifact_tags,
    tema_due_dates: asBool(obj.tema_due_dates, fallback.tema_due_dates),
    tema_priority: asBool(obj.tema_priority, fallback.tema_priority),
    // `custom_stage` / `custom_type` were one switch for Temi and items.
    tema_custom_stage: asBool(
      obj.tema_custom_stage,
      asBool(obj.custom_stage, fallback.tema_custom_stage),
    ),
    tema_custom_type: asBool(
      obj.tema_custom_type,
      asBool(obj.custom_type, fallback.tema_custom_type),
    ),
    item_custom_stage: asBool(
      obj.item_custom_stage,
      asBool(obj.custom_stage, fallback.item_custom_stage),
    ),
    item_custom_type: asBool(
      obj.item_custom_type,
      asBool(obj.custom_type, fallback.item_custom_type),
    ),
    core_only: asBool(obj.core_only, fallback.core_only),
    project_urls: asBool(obj.project_urls, fallback.project_urls),
    project_local_paths: asBool(
      obj.project_local_paths,
      fallback.project_local_paths,
    ),
    project_documents: asBool(
      obj.project_documents,
      fallback.project_documents,
    ),
    dimensions: {
      ...asProject.dimensions,
      type: true,
      status: true,
    },
    sal_phases: asProject.sal_phases,
    show_repository: asProject.show_repository,
  }
}

export function serializeWorkspaceEntityConfig(
  config: WorkspaceEntityConfig,
): string {
  return JSON.stringify(config)
}

/** ProjectConfig view used by existing getProjectConfig callers. */
export function projectConfigFromEntity(
  entity: WorkspaceEntityConfig,
): ProjectConfig {
  return {
    dimensions: entity.dimensions,
    sal_phases: entity.sal_phases,
    show_repository: entity.show_repository,
    stages: entity.stages,
    item_types: entity.item_types,
    statuses: entity.statuses,
    artifacts: [],
    priorities: entity.priorities,
    project_urls: entity.project_urls,
    project_local_paths: entity.project_local_paths,
    project_documents: entity.project_documents,
  }
}

/** Seed entity config from a legacy project/template config snapshot. */
export function entityConfigFromLegacyProjectConfig(
  raw: unknown,
  typeId = 'software_dev',
): WorkspaceEntityConfig {
  const parsed = parseProjectConfig(raw, typeId)
  const fallback = defaultWorkspaceEntityConfig()
  const seen = new Set<string>()
  const derived: LabeledOption[] = []
  for (const a of parsed.artifacts) {
    const gid = (a.group || '').trim()
    if (!gid || seen.has(gid)) continue
    seen.add(gid)
    const known = fallback.artifact_categories.find((c) => c.id === gid)
    derived.push(
      known ?? {
        id: gid,
        label_en: gid.charAt(0).toUpperCase() + gid.slice(1),
        label_it: gid.charAt(0).toUpperCase() + gid.slice(1),
      },
    )
  }
  return {
    stages: pinLabeledOptions(parsed.stages, canonicalStages()),
    item_types: pinLabeledOptions(
      parsed.item_types.filter((t) => t.id !== 'mixed'),
      canonicalItemTypes(),
    ),
    statuses: pinLabeledOptions(parsed.statuses, canonicalItemStatuses()),
    priorities: pinPriorities(parsed.priorities),
    artifact_categories: [],
    artifacts: [],
    artifact_tags: parsed.artifacts.map((a) => a.id).filter(Boolean),
    tema_due_dates: true,
    tema_priority: parsed.dimensions.priority,
    tema_custom_stage: false,
    tema_custom_type: false,
    item_custom_stage: false,
    item_custom_type: false,
    core_only: false,
    project_urls: true,
    project_local_paths: true,
    project_documents: true,
    dimensions: {
      ...parsed.dimensions,
      type: true,
      status: true,
    },
    sal_phases: parsed.sal_phases,
    show_repository: parsed.show_repository,
  }
}
