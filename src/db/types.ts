export type ItemStatus = 'todo' | 'in_progress' | 'done' | 'suspended'

/** Item urgency — 1 = top, 2 = default, 3 = lowest. Diamond icons in UI. */
export type ItemPriority = 1 | 2 | 3

/**
 * Built-in Pipeline stages (DEV | UAT | Production).
 * Any other string is a per-entity custom label.
 */
export type BuiltinTemaStage = 'sviluppo' | 'collaudo' | 'produzione'

/** Tema/Item lifecycle stage (builtin id or custom label). */
export type TemaStage = BuiltinTemaStage | (string & {})

/** Built-in work kinds. */
export type BuiltinItemType = 'bug_fix' | 'evo' | 'cr'

/** Work kind (builtin id or custom label). */
export type ItemType = BuiltinItemType | (string & {})

/**
 * Tema work kind — same set as Item.
 * Legacy dumps may still contain `mixed`; treated as unset.
 */
export type TemaType = ItemType | 'mixed'

/** Dynamics CRM solution artifact ids (and any template-defined artifact id). */
export type CrmArtifact =
  | 'plugin'
  | 'custom_api_action'
  | 'web_resource'
  | 'form'
  | 'view'
  | 'ribbon_solution'
  | 'workflow'
  | 'business_rule'
  | 'security_role'
  | 'role'
  | 'record_global_config'
  | 'solution_component_generic'
  | 'app_visual_studio'
  | (string & {})

export type Account = {
  id: string
  name: string
  active: boolean
  notes: string
  /** Accent color (hex) — sidebar projects + SAL tile banners. */
  color: string
  created_at: string
}

export type Project = {
  id: string
  /** null = no Account (optional). */
  account_id: string | null
  name: string
  summary: string
  /** Local datetime of first time track on a Tema or Item (set once). */
  start_date: string | null
  end_date: string | null
  /**
   * Legacy single repo URL — kept in sync with the first project URL link
   * for older dumps.
   */
  gitlab_url: string | null
  /** “Hot” flag for schematic focus / sidebar Hot group. */
  hot: boolean
  /** Manual order among Hot projects (Pickup blocks + sidebar Hot tree). */
  hot_sort_order: number
  /** Live / in-esercizio (SAL globe): green online, gray offline. */
  online: boolean
  /** Hidden from the active project tree; listed in Archive. */
  archived: boolean
  /**
   * Project type picklist id (software_dev, crm_delivery, …).
   * Replaces the former CRM boolean flag.
   */
  project_type: string
  /**
   * Editable JSON snapshot of template config (stages, types, statuses,
   * artifacts, priority, dimension toggles). Copied from a type template
   * and may diverge; user can save as a new template.
   */
  config_json: string
  created_at: string
}

/** Owner of a URL or local path entry. */
export type EntityLinkOwnerKind = 'project' | 'tema' | 'item'

/** URL (open in browser) or local filesystem path (open in Explorer). */
export type EntityLinkKind = 'url' | 'path'

export type EntityLink = {
  id: string
  owner_kind: EntityLinkOwnerKind
  owner_id: string
  link_kind: EntityLinkKind
  value: string
  /** Optional display name; Open still uses `value`. */
  title: string
  sort_order: number
  created_at: string
}

/** Stored relation kind between two items. */
export type ItemRelationKind = 'related' | 'depends_on'

/** Relation as seen from one item: `blocks` = the other item depends on this one. */
export type ItemRelationMode = 'related' | 'depends_on' | 'blocks'

export type ItemRelation = {
  id: string
  mode: ItemRelationMode
  other: Item
  created_at: string
}

/** File imported into a project — content stays in the local vault. */
export type ProjectDocument = {
  id: string
  project_id: string
  name: string
  mime: string
  content_b64: string
  size_bytes: number
  created_at: string
}

/** File imported into a note — content stays in the local vault. */
export type DocumentOwnerKind = 'tema' | 'item'

export type EntityDocument = {
  id: string
  owner_kind: DocumentOwnerKind
  owner_id: string
  name: string
  mime: string
  content_b64: string
  size_bytes: number
  created_at: string
}

/** One row of the Documents page: where a file is, without its content. */
export type ArchivedDocument = {
  id: string
  /** 'loose' = imported from the Documents page and not linked yet. */
  source: 'loose' | 'project' | 'tema' | 'item' | 'note'
  owner_id: string
  owner_title: string
  /** Null for loose documents and those of a note. */
  project_id: string | null
  project_name: string | null
  archived: boolean
  name: string
  size_bytes: number
  created_at: string
}

export type LooseDocument = {
  id: string
  name: string
  mime: string
  content_b64: string
  size_bytes: number
  created_at: string
}

/** Where a loose document can be moved. */
export type DocumentTarget = {
  kind: 'project' | 'tema' | 'item' | 'note'
  id: string
  title: string
  /** Project (and Topic) it sits in; empty for projects and notes. */
  context: string
}

export type NoteDocument = {
  id: string
  note_id: string
  name: string
  mime: string
  content_b64: string
  size_bytes: number
  created_at: string
}

/** Saved (or builtin) project configuration template. */
export type ProjectTemplate = {
  id: string
  name: string
  project_type: string
  builtin: boolean
  config_json: string
  created_at: string
  updated_at: string
}

/**
 * Per-vault workspace settings (single row).
 * Core nav (SAL, Pickup, Notes) is always on; additional nav is toggled here.
 * Entity stages/types/statuses live in entity_config_json (no Templates model).
 */
export type WorkspaceSettings = {
  show_time_tracking: boolean
  accounts_enabled: boolean
  /** @deprecated Templates removed — kept for dump compat; ignored by UI. */
  default_project_template_id: string | null
  nav_pipeline: boolean
  nav_time: boolean
  nav_learn: boolean
  nav_accounts: boolean
  nav_calendar: boolean
  /** Workspace Project / Tema / Item entity config JSON. */
  entity_config_json: string
}

export type Sal = {
  id: string
  /** Local calendar day YYYY-MM-DD (unique). */
  day: string
  title: string
  body: string
  created_at: string
  updated_at: string
}

/** Per-project block inside a SAL (Obsidian-style tiles). */
export type SalEntry = {
  id: string
  sal_id: string
  project_id: string
  hot: boolean
  /** Think stage (before DEV). */
  think: boolean
  developments: boolean
  uat: boolean
  in_production: boolean
  notes: string
  /** Tile banner color (hex). */
  color: string
  sort_order: number
}

/** Shared palette for account accents (also used historically for SAL tile colors). */
export const ACCOUNT_COLORS = [
  '#c9a227', // gold / yellow
  '#4f8f6e', // green
  '#3d6ea8', // blue
  '#8b5a9e', // purple
  '#c46a3a', // terracotta
  '#2a9d8f', // teal
  '#b03a5b', // rose
  '#5c6b7a', // slate
] as const

/** @deprecated Use ACCOUNT_COLORS — kept as alias for older SAL seed paths. */
export const SAL_TILE_COLORS = ACCOUNT_COLORS

/**
 * Office arrival for a local calendar day.
 * Expected leave is derived (arrival + leave_minutes, else the time in Settings) — Calendar markers only, not time track.
 */
export type OfficeDay = {
  /** Local calendar day YYYY-MM-DD (arrival day). */
  day: string
  /** Local wall-clock ISO YYYY-MM-DDTHH:MM:SS. */
  arrived_at: string
  /** Minutes until leaving chosen for this day; null on older days. */
  leave_minutes: number | null
  created_at: string
  updated_at: string
}

/** Ex Knowledge/Cluster — UI: Tema */
export type Tema = {
  id: string
  project_id: string
  title: string
  notes: string
  /** null = unset; builtin stages map to Pipeline columns; other text → Custom. */
  stage: TemaStage | null
  /**
   * null = unset; item type id.
   * Non-mixed types default new child items (no auto-Mixed).
   */
  tema_type: TemaType | null
  /** 1 = top, 2 = default, 3 = lowest — inherited by new items when enabled. */
  priority: ItemPriority
  /** Local datetime of first time track on this Tema or a child item (set once). */
  start_date: string | null
  /** Local datetime when every child item is Done (set once). */
  end_date: string | null
  /** Local datetime; date-only stored as T00:00:00. Manual. */
  due_at: string | null
  /** Kept off the team dashboard; new items inherit it. */
  dashboard_hidden: boolean
  created_at: string
  updated_at: string
}

export type Item = {
  /** Manual position set by dragging; null = never moved. */
  sort_order: number | null
  id: string
  project_id: string
  tema_id: string | null
  title: string
  body: string
  status: ItemStatus
  /** Type id or custom label. */
  item_type: ItemType | null
  /** Stage id or custom label (inherited from Tema on create). */
  stage: TemaStage | null
  /** Free-text artifact tag. */
  crm_artifact: CrmArtifact | null
  /** Component to promote through stages; listed in Pipeline once Done. */
  to_release: boolean
  /** 1 = top, 2 = default, 3 = lowest — diamond icons in UI. */
  priority: ItemPriority
  /** Lesson / provenance link to another item. */
  source_item_id: string | null
  start_at: string | null
  end_at: string | null
  /** Local datetime of first time track (set once; not user-editable). */
  start_date: string | null
  /** Local datetime when marked Done (set once; not user-editable). */
  end_date: string | null
  /** Manual due datetime; cannot be later than the parent Tema due. */
  due_at: string | null
  /** Kept off the team dashboard. */
  dashboard_hidden: boolean
  created_at: string
  updated_at: string
}

/** Team address book entry — a name to assign work to, not a user account. */
export type Person = {
  id: string
  name: string
  email: string
  /** Free text shown next to the name, e.g. “Development”. */
  role: string
  /** The owner of this vault. */
  is_me: boolean
}

export type AssignmentOwnerKind = 'tema' | 'item'

/**
 * daily = calendar Daily Notes (YYYY-MM-DD Daily/legacy Quick Note titles);
 * quick = Quick Notes (+ New note, early-save from Daily);
 * knowledge = note flagged as knowledge (still listed on Notes, highlighted);
 * question = note flagged as question (XOR with knowledge).
 */
export type NoteKind = 'daily' | 'quick' | 'knowledge' | 'question'

export type Note = {
  id: string
  title: string
  body: string
  /** Legacy optional link; Notes UI no longer assigns projects. */
  project_id: string | null
  kind: NoteKind
  created_at: string
  updated_at: string
}

/** Thematic group of lessons (Learn). */
export type Book = {
  id: string
  title: string
  /** Spine colour (hex). */
  color: string
  created_at: string
  updated_at: string
}

export type Lesson = {
  id: string
  title: string
  body: string
  source_item_id: string | null
  book_id: string | null
  created_at: string
  updated_at: string
}

export type NavSelection =
  | { kind: 'home' }
  | { kind: 'updates' }
  | { kind: 'schematic' }
  | { kind: 'pipeline' }
  | { kind: 'calendar' }
  | { kind: 'timeline' }
  | { kind: 'settings' }
  /** Settings for the active workspace vault (not app Settings). */
  | { kind: 'workspace-settings' }
  /** Entity label tables (stages, types, statuses, artifacts, priorities). */
  | { kind: 'properties-editor' }
  | { kind: 'workspaces' }
  | { kind: 'notes' }
  | { kind: 'note'; id: string }
  | { kind: 'lessons' }
  | { kind: 'lesson'; id: string }
  | { kind: 'sals' }
  | { kind: 'sal'; id: string }
  | { kind: 'accounts' }
  | { kind: 'documents' }
  | { kind: 'account'; id: string }
  /** Browse-all Projects list (core nav; always available). */
  | { kind: 'projects' }
  | { kind: 'archive' }
  /** Dedicated create-project page; optional Account prefill. */
  | { kind: 'new-project'; accountId?: string }
  | { kind: 'project'; id: string }
  /** Knowledge of a project; `id` is the project. */
  | { kind: 'manual'; id: string; pageId?: string }
  | { kind: 'tema'; id: string }
  | { kind: 'item'; id: string }

/** One area of the Knowledge of a project. */
export type ManualField = { id: string; name: string; value: string }

export type ManualPage = {
  id: string
  project_id: string
  title: string
  body: string
  updated_at: string
}

/** Nested project node in the sidebar / Pipeline tree. */
export type TreeProject = Project & {
  temi: Array<Tema & { items: Item[] }>
  looseItems: Item[]
}

export type TreeAccount = Account & {
  projects: TreeProject[]
}
