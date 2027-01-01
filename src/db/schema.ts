/**
 * The tables of a vault. To change them, see `upgrade.ts`.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#3d6ea8',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  /** Optional — projects may exist with no Account. */
  account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  start_date TEXT,
  end_date TEXT,
  gitlab_url TEXT,
  hot INTEGER NOT NULL DEFAULT 0,
  /** Manual order among Hot projects (Pickup + sidebar Hot tree). */
  hot_sort_order INTEGER NOT NULL DEFAULT 0,
  online INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  /** crm and project_type: not used any more. */
  crm INTEGER NOT NULL DEFAULT 1,
  project_type TEXT NOT NULL DEFAULT 'software_dev',
  /** What the project decides for itself, as JSON (ProjectOverrides). */
  config_json TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS topics (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  /** Stage id from vault entity config (builtin or custom). */
  stage TEXT,
  /** Type id from vault entity config (no Mixed in UI). */
  topic_type TEXT,
  /** 1 = top, 2 = default, 3 = lowest — inherited by new items when enabled. */
  priority INTEGER NOT NULL DEFAULT 2,
  /** Local datetime of first time track (set once). */
  start_date TEXT,
  /** Local datetime when every child item is Done (set once). */
  end_date TEXT,
  /** Local datetime; date-only stored as T00:00:00. Manual. */
  due_at TEXT,
  /** 1 = kept off the team dashboard; new items inherit it. */
  dashboard_hidden INTEGER NOT NULL DEFAULT 0,
  /** 1 = its notes are on the team dashboard too. */
  dashboard_notes INTEGER NOT NULL DEFAULT 0,
  /** Sections shown on the page; NULL = no choice yet (documentsOn, linksOn). */
  documents_on INTEGER,
  urls_on INTEGER,
  paths_on INTEGER,
  /** 1 = do not propose it for Knowledge again. */
  knowledge_skipped INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS items (
  /** Manual position set by dragging; NULL = never moved. */
  sort_order INTEGER,
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('todo', 'in_progress', 'done', 'suspended')),
  /** Type id or custom label. */
  item_type TEXT,
  /** Stage id or custom label (inherited from Topic on create). */
  stage TEXT,
  /** Free-text artifact tag. */
  crm_artifact TEXT,
  /** 1 = this item is a component to promote through stages (Pipeline). */
  to_release INTEGER NOT NULL DEFAULT 0,
  /** 1 = top, 2 = default, 3 = lowest. */
  priority INTEGER NOT NULL DEFAULT 2,
  source_item_id TEXT,
  start_at TEXT,
  end_at TEXT,
  /** Local datetime of first time track (set once; not work-start timestamp). */
  start_date TEXT,
  /** Local datetime when marked Done (set once). */
  end_date TEXT,
  /** Manual due datetime; date-only is T00:00:00; not later than parent Topic due. */
  due_at TEXT,
  /** 1 = kept off the team dashboard. */
  dashboard_hidden INTEGER NOT NULL DEFAULT 0,
  /** 1 = its notes are on the team dashboard too. */
  dashboard_notes INTEGER NOT NULL DEFAULT 0,
  /** Sections shown on the page; NULL = no choice yet (documentsOn, linksOn). */
  documents_on INTEGER,
  urls_on INTEGER,
  paths_on INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projects_account ON projects(account_id);
CREATE INDEX IF NOT EXISTS idx_topics_project ON topics(project_id);
CREATE INDEX IF NOT EXISTS idx_topics_due ON topics(due_at);
CREATE INDEX IF NOT EXISTS idx_topics_start_date ON topics(start_date);
CREATE INDEX IF NOT EXISTS idx_items_project ON items(project_id);
CREATE INDEX IF NOT EXISTS idx_items_topic ON items(topic_id);
CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);
CREATE INDEX IF NOT EXISTS idx_items_due ON items(due_at);
CREATE INDEX IF NOT EXISTS idx_items_start_date ON items(start_date);

CREATE TABLE IF NOT EXISTS time_entries (
  id TEXT PRIMARY KEY,
  item_id TEXT REFERENCES items(id) ON DELETE CASCADE,
  topic_id TEXT REFERENCES topics(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  note TEXT NOT NULL DEFAULT '',
  CHECK (item_id IS NOT NULL OR topic_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS activity_events (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,
  item_id TEXT REFERENCES items(id) ON DELETE SET NULL,
  detail TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_time_entries_item ON time_entries(item_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_topic ON time_entries(topic_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_started ON time_entries(started_at);
CREATE INDEX IF NOT EXISTS idx_activity_at ON activity_events(at);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  /** Optional legacy project link — unused in Notes UI. */
  project_id TEXT,
  /** daily | quick | knowledge | question — knowledge and question are mutually exclusive flags. */
  kind TEXT NOT NULL DEFAULT 'knowledge' CHECK (kind IN ('daily', 'quick', 'knowledge', 'question')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  color TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

/** Chapters are optional: a page can sit directly in its book. */
CREATE TABLE IF NOT EXISTS book_chapters (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_book_chapters_book ON book_chapters(book_id);

CREATE TABLE IF NOT EXISTS book_pages (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  source_item_id TEXT,
  /** NULL = a loose page. */
  book_id TEXT,
  chapter_id TEXT REFERENCES book_chapters(id) ON DELETE SET NULL,
  /** Place in the chapter, or among the pages of the book without one. */
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

/** The projects and Topics a page of Books is about. */
CREATE TABLE IF NOT EXISTS book_page_links (
  page_id TEXT NOT NULL REFERENCES book_pages(id) ON DELETE CASCADE,
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('project', 'topic')),
  owner_id TEXT NOT NULL,
  PRIMARY KEY (page_id, owner_kind, owner_id)
);

CREATE INDEX IF NOT EXISTS idx_book_page_links_owner
  ON book_page_links(owner_kind, owner_id);

CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes(updated_at);
CREATE INDEX IF NOT EXISTS idx_book_pages_updated ON book_pages(updated_at);

CREATE TABLE IF NOT EXISTS progress_reports (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_progress_reports_day ON progress_reports(day);
CREATE INDEX IF NOT EXISTS idx_progress_reports_updated ON progress_reports(updated_at);

CREATE TABLE IF NOT EXISTS progress_entries (
  id TEXT PRIMARY KEY,
  progress_report_id TEXT NOT NULL REFERENCES progress_reports(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  hot INTEGER NOT NULL DEFAULT 0,
  think INTEGER NOT NULL DEFAULT 0,
  developments INTEGER NOT NULL DEFAULT 0,
  uat INTEGER NOT NULL DEFAULT 0,
  in_production INTEGER NOT NULL DEFAULT 0,
  closed INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#c9a227',
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(progress_report_id, project_id)
);

CREATE INDEX IF NOT EXISTS idx_progress_entries_report ON progress_entries(progress_report_id);

/** Office arrival per local calendar day — Calendar markers only (no time track). */
CREATE TABLE IF NOT EXISTS office_days (
  day TEXT PRIMARY KEY,
  arrived_at TEXT NOT NULL,
  leave_minutes INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

/** Appointments of the Calendar: they have no status and no tracked time. */
CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  /** Of an online meeting, or of anything else to have at hand. */
  url TEXT NOT NULL DEFAULT '',
  /** The day, the first one if it repeats: YYYY-MM-DD. */
  day TEXT NOT NULL,
  /** HH:MM; NULL = no time. */
  start_time TEXT,
  end_time TEXT,
  /** NULL = once. */
  repeat TEXT CHECK (repeat IN ('daily', 'weekdays', 'weekly', 'biweekly', 'monthly', 'yearly')),
  /** The last day it can fall on; NULL = it goes on. */
  repeat_until TEXT,
  /** Days of the series without it, separated by a space. */
  skipped_days TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

/**
 * URLs and local filesystem paths on Project / Topic / Item.
 * Multiple rows per owner; UI keeps each entry separate (+ Add).
 */
CREATE TABLE IF NOT EXISTS entity_links (
  id TEXT PRIMARY KEY,
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('project', 'topic', 'item')),
  owner_id TEXT NOT NULL,
  link_kind TEXT NOT NULL CHECK (link_kind IN ('url', 'path')),
  value TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_entity_links_owner
  ON entity_links(owner_kind, owner_id, link_kind, sort_order);

/**
 * Relations between two items of the same project.
 * related: symmetric (pair stored with ids ordered).
 * depends_on: item_a depends on item_b (direction matters).
 */
CREATE TABLE IF NOT EXISTS item_relations (
  id TEXT PRIMARY KEY,
  item_a_id TEXT NOT NULL,
  item_b_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('related', 'depends_on')),
  created_at TEXT NOT NULL,
  CHECK (item_a_id <> item_b_id),
  UNIQUE (item_a_id, item_b_id)
);

CREATE INDEX IF NOT EXISTS idx_item_relations_a ON item_relations(item_a_id);
CREATE INDEX IF NOT EXISTS idx_item_relations_b ON item_relations(item_b_id);

/** The owner of the vault (is_me). Colleagues, and the rest of the columns: not used any more. */
CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  /** 1 = the owner of this vault (one row at most). */
  is_me INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

/** Who worked on a Topic or Item: not used any more. */
CREATE TABLE IF NOT EXISTS assignments (
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('topic', 'item')),
  owner_id TEXT NOT NULL,
  person_id TEXT NOT NULL,
  PRIMARY KEY (owner_kind, owner_id, person_id)
);

/** What is inside the documents (see src/vault/attachments.ts). */
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  sha256 TEXT NOT NULL DEFAULT '',
  content BLOB,
  deleted_on TEXT
);

/** Documents imported into a project. */
CREATE TABLE IF NOT EXISTS project_documents (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  file_id TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_project_documents_project
  ON project_documents(project_id);

/** Documents imported into a note. */
CREATE TABLE IF NOT EXISTS note_documents (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  file_id TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_note_documents_note
  ON note_documents(note_id);

/** Documents imported into a page of Books. */
CREATE TABLE IF NOT EXISTS book_page_documents (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL REFERENCES book_pages(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  file_id TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_book_page_documents_page
  ON book_page_documents(page_id);

/** Documents imported into a Topic or an Item. */
CREATE TABLE IF NOT EXISTS entity_documents (
  id TEXT PRIMARY KEY,
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('topic', 'item')),
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  file_id TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_entity_documents_owner
  ON entity_documents(owner_kind, owner_id);

/** Knowledge of a project: one row per area (see knowledge.ts). */
CREATE TABLE IF NOT EXISTS knowledge_pages (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_knowledge_pages_project
  ON knowledge_pages(project_id);

/** The Topics an area of Knowledge points to. */
CREATE TABLE IF NOT EXISTS knowledge_page_topics (
  page_id TEXT NOT NULL REFERENCES knowledge_pages(id) ON DELETE CASCADE,
  topic_id TEXT NOT NULL,
  PRIMARY KEY (page_id, topic_id)
);

/** The fields of a Knowledge, named by whoever writes them. */
CREATE TABLE IF NOT EXISTS knowledge_fields (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  value TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

/** Starting points for a Knowledge: property names and areas, as JSON. */
CREATE TABLE IF NOT EXISTS knowledge_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  content TEXT NOT NULL
);

/** Documents imported from the Documents page, not linked to anything yet. */
CREATE TABLE IF NOT EXISTS loose_documents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  file_id TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

/** The choices of the vault: one row. Only entity_config_json is still used. */
CREATE TABLE IF NOT EXISTS vault_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  show_time_tracking INTEGER NOT NULL DEFAULT 1,
  accounts_enabled INTEGER NOT NULL DEFAULT 1,
  nav_pipeline INTEGER NOT NULL DEFAULT 1,
  nav_time INTEGER NOT NULL DEFAULT 1,
  nav_learn INTEGER NOT NULL DEFAULT 1,
  nav_accounts INTEGER NOT NULL DEFAULT 1,
  nav_calendar INTEGER NOT NULL DEFAULT 1,
  entity_config_json TEXT NOT NULL DEFAULT ''
);

INSERT OR IGNORE INTO vault_settings (id) VALUES (1);
`
