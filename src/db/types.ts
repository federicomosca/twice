import type { ProgressPhase } from '../lib/progressPhase'

export type ItemStatus = 'todo' | 'in_progress' | 'done' | 'suspended'

/** 1 is the highest, 2 the normal one. */
export type ItemPriority = 1 | 2 | 3

export type Account = {
  id: string
  name: string
  active: boolean
  notes: string
  /** Accent color (hex) — sidebar projects + Progress tile banners. */
  color: string
  created_at: string
}

export type Project = {
  id: string
  /** null = no Account (optional). */
  account_id: string | null
  name: string
  summary: string
  /** Local datetime of first time track on a Topic or Item (set once). */
  start_date: string | null
  end_date: string | null
  /** “Hot” flag for pickup focus / sidebar Hot group. */
  hot: boolean
  /** Manual order among Hot projects (Pickup blocks + sidebar Hot tree). */
  hot_sort_order: number
  /** Live / in-esercizio (Progress globe): green online, gray offline. */
  online: boolean
  /** Hidden from the active project tree; listed in Archive. */
  archived: boolean
  /** What the project decides for itself, as JSON (see `ProjectOverrides`). */
  config_json: string
  created_at: string
}

/** What links, documents, people… belong to. */
export type Owner = { kind: 'project' | 'topic' | 'item'; id: string }

/** URL (open in browser) or local filesystem path (open in Explorer). */
export type EntityLinkKind = 'url' | 'path'

export type EntityLink = {
  id: string
  owner_kind: Owner['kind']
  owner_id: string
  link_kind: EntityLinkKind
  value: string
  /** Optional display name; Open still uses `value`. */
  title: string
  sort_order: number
  created_at: string
}

/** Relation as seen from one item: `blocks` = the other item depends on this one. */
export type ItemRelationMode = 'related' | 'depends_on' | 'blocks'

export type ItemRelation = { id: string; mode: ItemRelationMode; other: Item }

/** A file imported into the vault. */
export type VaultDocument = {
  id: string
  name: string
  mime: string
  /** What is inside it, in `files`. */
  file_id: string
  size_bytes: number
  created_at: string
}

export type NewDocument = Pick<VaultDocument, 'name' | 'file_id' | 'size_bytes'> & {
  mime?: string
}

/** Where a document is; loose = imported from the Documents page, not linked yet. */
export type DocumentPlace =
  | { kind: 'project' | 'topic' | 'item' | 'note' | 'book-page'; id: string }
  | { kind: 'loose' }

/** One row of the Documents page: a document and where it is. */
export type ArchivedDocument = {
  id: string
  source: DocumentPlace['kind']
  owner_id: string
  owner_title: string
  /** Null for loose documents and those of a note or a page of Books. */
  project_id: string | null
  project_name: string | null
  archived: boolean
  name: string
  file_id: string
  size_bytes: number
  created_at: string
}

/** Where a loose document can be moved. */
export type DocumentTarget = {
  kind: Exclude<DocumentPlace['kind'], 'loose'>
  id: string
  title: string
  /** Project (and Topic) or book it sits in; empty for projects and notes. */
  context: string
}

export type ProgressReport = {
  id: string
  /** Local calendar day YYYY-MM-DD (unique). */
  day: string
  title: string
}

/** The tile of a project in a Progress. */
export type ProgressEntry = {
  id: string
  project_id: string
  hot: boolean
  phase: ProgressPhase | null
  notes: string
  /** Tile banner color (hex). */
  color: string
  sort_order: number
}

/** Shared palette for account accents (also used historically for Progress tile colors). */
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
}

export type Repeat = 'daily' | 'weekdays' | 'weekly' | 'biweekly' | 'monthly' | 'yearly'

/** An appointment of the Calendar, or a series of them. */
export type Appointment = {
  id: string
  project_id: string | null
  title: string
  notes: string
  /** As typed; empty = none. */
  url: string
  /** `YYYY-MM-DD`, the first one if it repeats. */
  day: string
  /** `HH:MM` */
  start_time: string | null
  end_time: string | null
  /** null = once. */
  repeat: Repeat | null
  repeat_until: string | null
  /** Days of the series without it, separated by a space. */
  skipped_days: string
}

/** A goal of a project, reached through its Items. */
export type Topic = {
  id: string
  project_id: string
  title: string
  notes: string
  /** `development`, `testing`, `production` (the columns of the Pipeline), or a name given by the user. */
  stage: string | null
  /** The new Items in it start with this type. */
  topic_type: string | null
  /** The new Items in it start with this one, if the vault says so. */
  priority: ItemPriority
  /** Local datetime of first time track on this Topic or a child item (set once). */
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
  topic_id: string | null
  title: string
  body: string
  status: ItemStatus
  /** `bug_fix`, `cr`, `evo`, or a name given by the user. */
  item_type: string | null
  /** As in the Topics. */
  stage: string | null
  /** Free-text artifact tag. */
  crm_artifact: string | null
  /** Component to promote through stages; listed in Pipeline once Done. */
  to_release: boolean
  priority: ItemPriority
  /** BookPage / provenance link to another item. */
  source_item_id: string | null
  /** When it was last marked Done. */
  end_at: string | null
  /** Local datetime of first time track (set once; not user-editable). */
  start_date: string | null
  /** Local datetime when marked Done (set once; not user-editable). */
  end_date: string | null
  /** Manual due datetime; cannot be later than the parent Topic due. */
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

export type Note = {
  id: string
  title: string
  body: string
  created_at: string
  updated_at: string
}

/** A book: pages in order, some of them in chapters. */
export type Book = {
  id: string
  title: string
  description: string
  /** Spine colour (hex). */
  color: string
  created_at: string
  updated_at: string
}

export type BookChapter = {
  id: string
  book_id: string
  title: string
}

export type BookPage = {
  id: string
  title: string
  body: string
  source_item_id: string | null
  book_id: string
  /** null = directly in the book. */
  chapter_id: string | null
  created_at: string
  updated_at: string
}

export type NavSelection =
  | { kind: 'home' }
  | { kind: 'updates' }
  | { kind: 'pickup' }
  | { kind: 'pipeline' }
  | { kind: 'calendar' }
  | { kind: 'timeline' }
  | { kind: 'settings' }
  /** Settings for the active vault (not app Settings). */
  | { kind: 'vault-settings' }
  /** Entity label tables (stages, types, statuses, artifacts, priorities). */
  | { kind: 'properties-editor' }
  | { kind: 'vaults' }
  | { kind: 'notes' }
  | { kind: 'note'; id: string }
  | { kind: 'books' }
  /** The list of the Knowledge of every project. */
  | { kind: 'manuals' }
  | { kind: 'book'; id: string }
  | { kind: 'book-page'; id: string }
  | { kind: 'progress' }
  | { kind: 'progress-report'; id: string }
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
  | { kind: 'knowledge'; id: string; pageId?: string }
  | { kind: 'topic'; id: string }
  | { kind: 'item'; id: string }

/** One area of the Knowledge of a project. */
export type KnowledgeField = { id: string; name: string; value: string }

export type KnowledgePage = {
  id: string
  project_id: string
  title: string
  body: string
  updated_at: string
}

/** Nested project node in the sidebar / Pipeline tree. */
export type TreeProject = Project & {
  topics: Array<Topic & { items: Item[] }>
  looseItems: Item[]
}

export type TreeAccount = Account & {
  projects: TreeProject[]
}

/** The whole vault: the archived projects are left out. */
export type Tree = {
  accounts: TreeAccount[]
  /** The projects without an account. */
  unassigned: TreeProject[]
}
