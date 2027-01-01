-- A vault of version 7: the one of version 6 with the notes of the Topics on the dashboard (see upgrade.test.ts).
CREATE TABLE "accounts" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#3d6ea8',
  created_at TEXT NOT NULL
);
CREATE TABLE "projects" (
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
CREATE TABLE "topics" (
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
CREATE TABLE "items" (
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
  /** 1 = top, 2 = default, 3 = lowest. Legacy top_priority true→1, false→2. */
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
CREATE TABLE "time_entries" (
  id TEXT PRIMARY KEY,
  item_id TEXT REFERENCES items(id) ON DELETE CASCADE,
  topic_id TEXT REFERENCES topics(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  note TEXT NOT NULL DEFAULT '',
  CHECK (item_id IS NOT NULL OR topic_id IS NOT NULL)
);
CREATE TABLE "activity_events" (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,
  item_id TEXT REFERENCES items(id) ON DELETE SET NULL,
  detail TEXT NOT NULL DEFAULT ''
);
CREATE TABLE "notes" (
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
CREATE TABLE "books" (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  color TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE "book_chapters" (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE "book_pages" (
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
CREATE TABLE "book_page_links" (
  page_id TEXT NOT NULL REFERENCES book_pages(id) ON DELETE CASCADE,
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('project', 'topic')),
  owner_id TEXT NOT NULL,
  PRIMARY KEY (page_id, owner_kind, owner_id)
);
CREATE TABLE "progress_reports" (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE "progress_entries" (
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
CREATE TABLE "office_days" (
  day TEXT PRIMARY KEY,
  arrived_at TEXT NOT NULL,
  leave_minutes INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE "appointments" (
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
CREATE TABLE "entity_links" (
  id TEXT PRIMARY KEY,
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('project', 'topic', 'item')),
  owner_id TEXT NOT NULL,
  link_kind TEXT NOT NULL CHECK (link_kind IN ('url', 'path')),
  value TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE "item_relations" (
  id TEXT PRIMARY KEY,
  item_a_id TEXT NOT NULL,
  item_b_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('related', 'depends_on')),
  created_at TEXT NOT NULL,
  CHECK (item_a_id <> item_b_id),
  UNIQUE (item_a_id, item_b_id)
);
CREATE TABLE "people" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  /** 1 = the owner of this vault (one row at most). */
  is_me INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE "assignments" (
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('topic', 'item')),
  owner_id TEXT NOT NULL,
  person_id TEXT NOT NULL,
  PRIMARY KEY (owner_kind, owner_id, person_id)
);
CREATE TABLE "project_documents" (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  file_id TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE "note_documents" (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  file_id TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE "book_page_documents" (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL REFERENCES book_pages(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  file_id TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE "entity_documents" (
  id TEXT PRIMARY KEY,
  owner_kind TEXT NOT NULL CHECK (owner_kind IN ('topic', 'item')),
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  file_id TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE "knowledge_pages" (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE "knowledge_page_topics" (
  page_id TEXT NOT NULL REFERENCES knowledge_pages(id) ON DELETE CASCADE,
  topic_id TEXT NOT NULL,
  PRIMARY KEY (page_id, topic_id)
);
CREATE TABLE "knowledge_fields" (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  value TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE "knowledge_templates" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  content TEXT NOT NULL
);
CREATE TABLE "loose_documents" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  file_id TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE "vault_settings" (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  show_time_tracking INTEGER NOT NULL DEFAULT 1,
  accounts_enabled INTEGER NOT NULL DEFAULT 1,
  default_project_template_id TEXT REFERENCES project_templates(id) ON DELETE SET NULL,
  nav_pipeline INTEGER NOT NULL DEFAULT 1,
  nav_time INTEGER NOT NULL DEFAULT 1,
  nav_learn INTEGER NOT NULL DEFAULT 1,
  nav_accounts INTEGER NOT NULL DEFAULT 1,
  nav_calendar INTEGER NOT NULL DEFAULT 1,
  entity_config_json TEXT NOT NULL DEFAULT ''
);
CREATE TABLE "schema_flags" (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE "project_type_defs" (
  id TEXT PRIMARY KEY,
  label_en TEXT NOT NULL,
  label_it TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  builtin INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE "project_templates" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  project_type TEXT NOT NULL,
  builtin INTEGER NOT NULL DEFAULT 0,
  config_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE files (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  sha256 TEXT NOT NULL DEFAULT '',
  content BLOB,
  deleted_on TEXT
);
CREATE INDEX idx_projects_account ON projects(account_id);
CREATE INDEX idx_topics_project ON topics(project_id);
CREATE INDEX idx_topics_due ON topics(due_at);
CREATE INDEX idx_topics_start_date ON topics(start_date);
CREATE INDEX idx_items_project ON items(project_id);
CREATE INDEX idx_items_topic ON items(topic_id);
CREATE INDEX idx_items_status ON items(status);
CREATE INDEX idx_items_due ON items(due_at);
CREATE INDEX idx_items_start_date ON items(start_date);
CREATE INDEX idx_time_entries_item ON time_entries(item_id);
CREATE INDEX idx_time_entries_topic ON time_entries(topic_id);
CREATE INDEX idx_time_entries_started ON time_entries(started_at);
CREATE INDEX idx_activity_at ON activity_events(at);
CREATE INDEX idx_book_chapters_book ON book_chapters(book_id);
CREATE INDEX idx_book_page_links_owner
  ON book_page_links(owner_kind, owner_id);
CREATE INDEX idx_notes_updated ON notes(updated_at);
CREATE INDEX idx_book_pages_updated ON book_pages(updated_at);
CREATE UNIQUE INDEX idx_progress_reports_day ON progress_reports(day);
CREATE INDEX idx_progress_reports_updated ON progress_reports(updated_at);
CREATE INDEX idx_progress_entries_report ON progress_entries(progress_report_id);
CREATE INDEX idx_entity_links_owner
  ON entity_links(owner_kind, owner_id, link_kind, sort_order);
CREATE INDEX idx_item_relations_a ON item_relations(item_a_id);
CREATE INDEX idx_item_relations_b ON item_relations(item_b_id);
CREATE INDEX idx_project_documents_project
  ON project_documents(project_id);
CREATE INDEX idx_note_documents_note
  ON note_documents(note_id);
CREATE INDEX idx_book_page_documents_page
  ON book_page_documents(page_id);
CREATE INDEX idx_entity_documents_owner
  ON entity_documents(owner_kind, owner_id);
CREATE INDEX idx_knowledge_pages_project
  ON knowledge_pages(project_id);
INSERT INTO accounts (id, name, active, notes, color, created_at) VALUES ('a1', 'Rossi & C.', 1, 'account note', '#aa3311', '2026-03-02T09:00:00');
INSERT INTO accounts (id, name, active, notes, color, created_at) VALUES ('a2', 'Bianchi', 1, '', '#118844', '2026-03-02T09:00:00');
INSERT INTO projects (id, account_id, name, summary, start_date, end_date, gitlab_url, hot, hot_sort_order, online, archived, crm, project_type, config_json, created_at) VALUES ('p1', 'a1', 'Sito web', 'summary', '2026-03-01', NULL, 'https://example.com/repo?a=1&b=2', 1, 0, 0, 0, 1, 'software_dev', '', '2026-03-02T09:00:00');
INSERT INTO projects (id, account_id, name, summary, start_date, end_date, gitlab_url, hot, hot_sort_order, online, archived, crm, project_type, config_json, created_at) VALUES ('p2', 'a2', 'Archivio', '', NULL, NULL, NULL, 0, 0, 1, 1, 0, 'software_dev', '', '2026-03-02T09:00:00');
INSERT INTO topics (id, project_id, title, notes, stage, topic_type, priority, start_date, end_date, due_at, dashboard_hidden, dashboard_notes, documents_on, urls_on, paths_on, knowledge_skipped, created_at, updated_at) VALUES ('t1', 'p1', 'Login', 'topic note', 'development', NULL, 2, NULL, NULL, NULL, 0, 1, NULL, NULL, NULL, NULL, '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO items (sort_order, id, project_id, topic_id, title, body, status, item_type, stage, crm_artifact, to_release, priority, source_item_id, start_at, end_at, start_date, end_date, due_at, dashboard_hidden, dashboard_notes, documents_on, urls_on, paths_on, created_at, updated_at) VALUES (NULL, 'i1', 'p1', 't1', 'Errore di accesso', '**body** with 😀', 'todo', 'bug_fix', 'testing', NULL, 0, 1, NULL, '2026-03-02T09:00:00', NULL, NULL, NULL, NULL, 0, 1, NULL, NULL, NULL, '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO items (sort_order, id, project_id, topic_id, title, body, status, item_type, stage, crm_artifact, to_release, priority, source_item_id, start_at, end_at, start_date, end_date, due_at, dashboard_hidden, dashboard_notes, documents_on, urls_on, paths_on, created_at, updated_at) VALUES (NULL, 'i2', 'p1', NULL, 'Quick', '', 'done', 'evo', NULL, NULL, 0, 2, NULL, NULL, NULL, NULL, NULL, NULL, 1, 0, NULL, NULL, NULL, '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO items (sort_order, id, project_id, topic_id, title, body, status, item_type, stage, crm_artifact, to_release, priority, source_item_id, start_at, end_at, start_date, end_date, due_at, dashboard_hidden, dashboard_notes, documents_on, urls_on, paths_on, created_at, updated_at) VALUES (NULL, 'i3', 'p2', NULL, 'Sospeso', '', 'suspended', NULL, NULL, NULL, 0, 2, 'i1', NULL, NULL, NULL, NULL, '2026-04-01', 0, 0, NULL, NULL, NULL, '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO time_entries (id, item_id, topic_id, started_at, ended_at, note) VALUES ('e1', 'i1', NULL, '2026-03-02T09:00:00', '2026-03-02T10:30:00', 'worked');
INSERT INTO time_entries (id, item_id, topic_id, started_at, ended_at, note) VALUES ('e2', 'i2', NULL, '2026-03-03T09:00:00', '2026-03-03T09:05:00', '');
INSERT INTO activity_events (id, at, kind, item_id, detail) VALUES ('v1', '2026-03-02T09:00:00', 'timer_start', 'i1', '');
INSERT INTO notes (id, title, body, project_id, kind, created_at, updated_at) VALUES ('n1', 'Riunione', 'note body', 'p1', 'daily', '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO notes (id, title, body, project_id, kind, created_at, updated_at) VALUES ('n2', 'Appunti', 'x', NULL, 'knowledge', '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO books (id, title, description, color, created_at, updated_at) VALUES ('b1', 'Manuali', 'What I learnt', '#445566', '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO book_chapters (id, book_id, title, sort_order) VALUES ('c1', 'b1', 'Accessi', 0);
INSERT INTO book_pages (id, title, body, source_item_id, book_id, chapter_id, sort_order, created_at, updated_at) VALUES ('l1', 'Imparato', 'lesson body', 'i1', 'b1', NULL, 0, '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO book_pages (id, title, body, source_item_id, book_id, chapter_id, sort_order, created_at, updated_at) VALUES ('l2', 'Nel capitolo', 'See [Login](twice://topic/t1)', NULL, 'b1', 'c1', 0, '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO book_page_links (page_id, owner_kind, owner_id) VALUES ('l1', 'topic', 't1');
INSERT INTO progress_reports (id, day, title, body, created_at, updated_at) VALUES ('s1', '2026-03-02', 'SAL 1', 'progress body', '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO progress_entries (id, progress_report_id, project_id, hot, think, developments, uat, in_production, closed, notes, color, sort_order) VALUES ('se1', 's1', 'p1', 1, 0, 1, 0, 0, 0, 'entry note', '#c9a227', 0);
INSERT INTO entity_links (id, owner_kind, owner_id, link_kind, value, title, sort_order, created_at) VALUES ('k1', 'project', 'p1', 'url', 'https://example.com/repo?a=1&b=2', 'Repo', 0, '2026-03-02T09:00:00');
INSERT INTO item_relations (id, item_a_id, item_b_id, kind, created_at) VALUES ('r1', 'i1', 'i2', 'related', '2026-03-02T09:00:00');
INSERT INTO people (id, name, email, role, is_me, sort_order) VALUES ('u1', 'Anna Verdi', 'anna@example.com', 'dev', 1, 0);
INSERT INTO assignments (owner_kind, owner_id, person_id) VALUES ('item', 'i1', 'u1');
INSERT INTO assignments (owner_kind, owner_id, person_id) VALUES ('topic', 't1', 'u1');
INSERT INTO project_documents (id, project_id, name, mime, file_id, size_bytes, created_at) VALUES ('d1', 'p1', 'doc.txt', 'text/plain', '6ddf8f28-9132-49d8-85a5-95b1c0c5fb45', 5, '2026-03-02T09:00:00');
INSERT INTO note_documents (id, note_id, name, mime, file_id, size_bytes, created_at) VALUES ('d2', 'n1', 'nota.txt', 'text/plain', '8274b6d1-758c-42a7-81b9-1dda432dd449', 5, '2026-03-02T09:00:00');
INSERT INTO book_page_documents (id, page_id, name, mime, file_id, size_bytes, created_at) VALUES ('d3', 'l1', 'a.txt', 'text/plain', '43ce621a-6cf1-4b5e-b864-7eb07825ac31', 5, '2026-03-02T09:00:00');
INSERT INTO knowledge_pages (id, project_id, title, body, sort_order, created_at, updated_at) VALUES ('m1', 'p1', 'Area', 'text', 0, '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO knowledge_page_topics (page_id, topic_id) VALUES ('m1', 't1');
INSERT INTO vault_settings (id, show_time_tracking, accounts_enabled, default_project_template_id, nav_pipeline, nav_time, nav_learn, nav_accounts, nav_calendar, entity_config_json) VALUES (1, 1, 1, NULL, 1, 1, 1, 1, 1, '{"stages":[{"id":"development","label_en":"Development","label_it":"Sviluppo"},{"id":"testing","label_en":"UAT","label_it":"Collaudo"},{"id":"production","label_en":"Production","label_it":"Produzione"}],"item_types":[{"id":"bug_fix","label_en":"Bug fix","label_it":"Bug fix"},{"id":"cr","label_en":"CR","label_it":"CR"},{"id":"evo","label_en":"Evolutiva","label_it":"Evolutiva"}],"statuses":[{"id":"in_progress","label_en":"In progress","label_it":"In progress"},{"id":"todo","label_en":"To do","label_it":"To do"},{"id":"suspended","label_en":"Suspended","label_it":"Suspended"},{"id":"done","label_en":"Done","label_it":"Done"}],"priorities":[{"value":3,"label_en":"Low","label_it":"Low"},{"value":2,"label_en":"Normal","label_it":"Normal"},{"value":1,"label_en":"High","label_it":"High"}],"artifact_categories":[],"artifacts":[],"artifact_tags":[],"topic_due_dates":true,"topic_priority":true,"topic_custom_stage":true,"topic_custom_type":true,"item_custom_stage":true,"item_custom_type":true,"core_only":false,"project_urls":true,"project_local_paths":true,"project_documents":true,"dimensions":{"status":true,"type":true,"priority":true},"progress_phases":true,"show_repository":true}');
INSERT INTO schema_flags (key, value) VALUES ('item_priority_123', '1');
INSERT INTO schema_flags (key, value) VALUES ('projects_account_optional_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('gitlab_url_to_entity_links_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('calendar_datetime_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('project_hot_sort_order_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('notes_kind_quick_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('template_dims_free_text_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('time_entries_item_tema_stamp_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('workspace_entity_config_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('item_end_date_split_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('notes_kind_question_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('tema_stage_think_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('item_type_analysis_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('time_entries_tema_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('item_status_in_progress_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('project_types_templates_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('workspace_settings_v1', '1');
INSERT INTO schema_flags (key, value) VALUES ('entity_canonical_lists_v1', '1');
INSERT INTO project_type_defs (id, label_en, label_it, sort_order, builtin) VALUES ('software_dev', 'Software development', 'Sviluppo software', 0, 1);
INSERT INTO project_type_defs (id, label_en, label_it, sort_order, builtin) VALUES ('crm_delivery', 'CRM / Dynamics delivery', 'Delivery CRM / Dynamics', 1, 1);
INSERT INTO project_type_defs (id, label_en, label_it, sort_order, builtin) VALUES ('migration', 'Migration', 'Migrazione', 2, 1);
INSERT INTO project_type_defs (id, label_en, label_it, sort_order, builtin) VALUES ('integration', 'Integration', 'Integrazione', 3, 1);
INSERT INTO project_type_defs (id, label_en, label_it, sort_order, builtin) VALUES ('data_etl', 'Data / ETL', 'Dati / ETL', 4, 1);
INSERT INTO project_type_defs (id, label_en, label_it, sort_order, builtin) VALUES ('infra_devops', 'Infrastructure / DevOps', 'Infrastruttura / DevOps', 5, 1);
INSERT INTO project_type_defs (id, label_en, label_it, sort_order, builtin) VALUES ('support', 'Support / Maintenance', 'Supporto / Manutenzione', 6, 1);
INSERT INTO project_type_defs (id, label_en, label_it, sort_order, builtin) VALUES ('analysis_consulting', 'Analysis / Consulting', 'Analisi / Consulenza', 7, 1);
INSERT INTO project_type_defs (id, label_en, label_it, sort_order, builtin) VALUES ('compliance', 'Compliance / Certification', 'Compliance / Certificazione', 8, 1);
INSERT INTO project_templates (id, name, project_type, builtin, config_json, created_at, updated_at) VALUES ('tpl-builtin-software_dev', 'Software development', 'software_dev', 1, '{"dimensions":{"status":true,"type":true,"priority":true},"progress_phases":true,"show_repository":true,"stages":[{"id":"development","label_en":"Development","label_it":"Sviluppo"},{"id":"testing","label_en":"UAT","label_it":"Collaudo"},{"id":"production","label_en":"Production","label_it":"Produzione"}],"item_types":[{"id":"bug_fix","label_en":"Bug fix","label_it":"Bug fix"},{"id":"cr","label_en":"CR","label_it":"CR"},{"id":"evo","label_en":"Evolutiva","label_it":"Evolutiva"}],"statuses":[{"id":"in_progress","label_en":"In progress","label_it":"In progress"},{"id":"todo","label_en":"To do","label_it":"To do"},{"id":"suspended","label_en":"Suspended","label_it":"Suspended"},{"id":"done","label_en":"Done","label_it":"Done"}],"artifacts":[],"priorities":[{"value":3,"label_en":"Low","label_it":"Low"},{"value":2,"label_en":"Normal","label_it":"Normal"},{"value":1,"label_en":"High","label_it":"High"}]}', '2026-12-29T00:51:48', '2026-12-29T00:51:48');
INSERT INTO project_templates (id, name, project_type, builtin, config_json, created_at, updated_at) VALUES ('tpl-builtin-crm_delivery', 'CRM / Dynamics delivery', 'crm_delivery', 1, '{"dimensions":{"status":true,"type":true,"priority":true},"progress_phases":true,"show_repository":true,"stages":[{"id":"development","label_en":"Development","label_it":"Sviluppo"},{"id":"testing","label_en":"UAT","label_it":"Collaudo"},{"id":"production","label_en":"Production","label_it":"Produzione"}],"item_types":[{"id":"bug_fix","label_en":"Bug fix","label_it":"Bug fix"},{"id":"cr","label_en":"CR","label_it":"CR"},{"id":"evo","label_en":"Evolutiva","label_it":"Evolutiva"}],"statuses":[{"id":"in_progress","label_en":"In progress","label_it":"In progress"},{"id":"todo","label_en":"To do","label_it":"To do"},{"id":"suspended","label_en":"Suspended","label_it":"Suspended"},{"id":"done","label_en":"Done","label_it":"Done"}],"artifacts":[],"priorities":[{"value":3,"label_en":"Low","label_it":"Low"},{"value":2,"label_en":"Normal","label_it":"Normal"},{"value":1,"label_en":"High","label_it":"High"}]}', '2026-12-29T00:51:48', '2026-12-29T00:51:48');
INSERT INTO project_templates (id, name, project_type, builtin, config_json, created_at, updated_at) VALUES ('tpl-builtin-migration', 'Migration', 'migration', 1, '{"dimensions":{"status":true,"type":true,"priority":true},"progress_phases":false,"show_repository":true,"stages":[{"id":"discovery","label_en":"Discovery","label_it":"Discovery"},{"id":"mapping","label_en":"Mapping","label_it":"Mapping"},{"id":"cutover","label_en":"Cutover","label_it":"Cutover"},{"id":"hypercare","label_en":"Hypercare","label_it":"Hypercare"}],"item_types":[{"id":"task","label_en":"Task","label_it":"Task"},{"id":"issue","label_en":"Issue","label_it":"Issue"},{"id":"risk","label_en":"Risk","label_it":"Rischio"},{"id":"analysis","label_en":"Analysis","label_it":"Analisi"}],"statuses":[{"id":"in_progress","label_en":"In progress","label_it":"In progress"},{"id":"todo","label_en":"To do","label_it":"To do"},{"id":"suspended","label_en":"Suspended","label_it":"Suspended"},{"id":"done","label_en":"Done","label_it":"Done"}],"artifacts":[],"priorities":[{"value":3,"label_en":"Low","label_it":"Low"},{"value":2,"label_en":"Normal","label_it":"Normal"},{"value":1,"label_en":"High","label_it":"High"}]}', '2026-12-29T00:51:48', '2026-12-29T00:51:48');
INSERT INTO project_templates (id, name, project_type, builtin, config_json, created_at, updated_at) VALUES ('tpl-builtin-integration', 'Integration', 'integration', 1, '{"dimensions":{"status":true,"type":true,"priority":true},"progress_phases":false,"show_repository":true,"stages":[{"id":"design","label_en":"Design","label_it":"Design"},{"id":"build","label_en":"Build","label_it":"Build"},{"id":"test","label_en":"Test","label_it":"Test"},{"id":"go_live","label_en":"Go-live","label_it":"Go-live"}],"item_types":[{"id":"api","label_en":"API","label_it":"API"},{"id":"mapping","label_en":"Mapping","label_it":"Mapping"},{"id":"bug_fix","label_en":"Bug fix","label_it":"Bug fix"},{"id":"analysis","label_en":"Analysis","label_it":"Analisi"}],"statuses":[{"id":"in_progress","label_en":"In progress","label_it":"In progress"},{"id":"todo","label_en":"To do","label_it":"To do"},{"id":"suspended","label_en":"Suspended","label_it":"Suspended"},{"id":"done","label_en":"Done","label_it":"Done"}],"artifacts":[],"priorities":[{"value":3,"label_en":"Low","label_it":"Low"},{"value":2,"label_en":"Normal","label_it":"Normal"},{"value":1,"label_en":"High","label_it":"High"}]}', '2026-12-29T00:51:48', '2026-12-29T00:51:48');
INSERT INTO project_templates (id, name, project_type, builtin, config_json, created_at, updated_at) VALUES ('tpl-builtin-data_etl', 'Data / ETL', 'data_etl', 1, '{"dimensions":{"status":true,"type":true,"priority":true},"progress_phases":false,"show_repository":true,"stages":[{"id":"source","label_en":"Source","label_it":"Sorgente"},{"id":"transform","label_en":"Transform","label_it":"Transform"},{"id":"validate","label_en":"Validate","label_it":"Validazione"},{"id":"load","label_en":"Load","label_it":"Load"}],"item_types":[{"id":"pipeline","label_en":"Pipeline","label_it":"Pipeline"},{"id":"quality","label_en":"Data quality","label_it":"Qualità dati"},{"id":"bug_fix","label_en":"Bug fix","label_it":"Bug fix"},{"id":"analysis","label_en":"Analysis","label_it":"Analisi"}],"statuses":[{"id":"in_progress","label_en":"In progress","label_it":"In progress"},{"id":"todo","label_en":"To do","label_it":"To do"},{"id":"suspended","label_en":"Suspended","label_it":"Suspended"},{"id":"done","label_en":"Done","label_it":"Done"}],"artifacts":[],"priorities":[{"value":3,"label_en":"Low","label_it":"Low"},{"value":2,"label_en":"Normal","label_it":"Normal"},{"value":1,"label_en":"High","label_it":"High"}]}', '2026-12-29T00:51:48', '2026-12-29T00:51:48');
INSERT INTO project_templates (id, name, project_type, builtin, config_json, created_at, updated_at) VALUES ('tpl-builtin-infra_devops', 'Infrastructure / DevOps', 'infra_devops', 1, '{"dimensions":{"status":true,"type":true,"priority":true},"progress_phases":false,"show_repository":true,"stages":[{"id":"plan","label_en":"Plan","label_it":"Piano"},{"id":"provision","label_en":"Provision","label_it":"Provision"},{"id":"harden","label_en":"Harden","label_it":"Harden"},{"id":"operate","label_en":"Operate","label_it":"Operate"}],"item_types":[{"id":"infra","label_en":"Infra","label_it":"Infra"},{"id":"automation","label_en":"Automation","label_it":"Automazione"},{"id":"incident","label_en":"Incident","label_it":"Incidente"},{"id":"change","label_en":"Change","label_it":"Change"}],"statuses":[{"id":"in_progress","label_en":"In progress","label_it":"In progress"},{"id":"todo","label_en":"To do","label_it":"To do"},{"id":"suspended","label_en":"Suspended","label_it":"Suspended"},{"id":"done","label_en":"Done","label_it":"Done"}],"artifacts":[],"priorities":[{"value":3,"label_en":"Low","label_it":"Low"},{"value":2,"label_en":"Normal","label_it":"Normal"},{"value":1,"label_en":"High","label_it":"High"}]}', '2026-12-29T00:51:48', '2026-12-29T00:51:48');
INSERT INTO project_templates (id, name, project_type, builtin, config_json, created_at, updated_at) VALUES ('tpl-builtin-support', 'Support / Maintenance', 'support', 1, '{"dimensions":{"status":true,"type":true,"priority":true},"progress_phases":false,"show_repository":false,"stages":[{"id":"intake","label_en":"Intake","label_it":"Intake"},{"id":"in_progress","label_en":"In progress","label_it":"In corso"},{"id":"waiting","label_en":"Waiting","label_it":"In attesa"},{"id":"resolved","label_en":"Resolved","label_it":"Risolto"}],"item_types":[{"id":"incident","label_en":"Incident","label_it":"Incidente"},{"id":"request","label_en":"Request","label_it":"Richiesta"},{"id":"change","label_en":"Change","label_it":"Change"}],"statuses":[{"id":"todo","label_en":"To do","label_it":"Da fare"},{"id":"done","label_en":"Done","label_it":"Fatto"}],"artifacts":[],"priorities":[{"value":3,"label_en":"Low","label_it":"Low"},{"value":2,"label_en":"Normal","label_it":"Normal"},{"value":1,"label_en":"High","label_it":"High"}]}', '2026-12-29T00:51:48', '2026-12-29T00:51:48');
INSERT INTO project_templates (id, name, project_type, builtin, config_json, created_at, updated_at) VALUES ('tpl-builtin-analysis_consulting', 'Analysis / Consulting', 'analysis_consulting', 1, '{"dimensions":{"status":true,"type":true,"priority":true},"progress_phases":false,"show_repository":false,"stages":[{"id":"intake","label_en":"Intake","label_it":"Intake"},{"id":"analysis","label_en":"Analysis","label_it":"Analisi"},{"id":"proposal","label_en":"Proposal","label_it":"Proposta"},{"id":"handoff","label_en":"Handoff","label_it":"Handoff"}],"item_types":[{"id":"analysis","label_en":"Analysis","label_it":"Analisi"},{"id":"workshop","label_en":"Workshop","label_it":"Workshop"},{"id":"deliverable","label_en":"Deliverable","label_it":"Deliverable"}],"statuses":[{"id":"in_progress","label_en":"In progress","label_it":"In progress"},{"id":"todo","label_en":"To do","label_it":"To do"},{"id":"suspended","label_en":"Suspended","label_it":"Suspended"},{"id":"done","label_en":"Done","label_it":"Done"}],"artifacts":[],"priorities":[{"value":3,"label_en":"Low","label_it":"Low"},{"value":2,"label_en":"Normal","label_it":"Normal"},{"value":1,"label_en":"High","label_it":"High"}]}', '2026-12-29T00:51:48', '2026-12-29T00:51:48');
INSERT INTO project_templates (id, name, project_type, builtin, config_json, created_at, updated_at) VALUES ('tpl-builtin-compliance', 'Compliance / Certification', 'compliance', 1, '{"dimensions":{"status":true,"type":true,"priority":true},"progress_phases":false,"show_repository":false,"stages":[{"id":"plan","label_en":"Plan","label_it":"Piano"},{"id":"evidence","label_en":"Evidence","label_it":"Evidenze"},{"id":"audit","label_en":"Audit","label_it":"Audit"},{"id":"certified","label_en":"Certified","label_it":"Certificato"}],"item_types":[{"id":"control","label_en":"Control","label_it":"Controllo"},{"id":"evidence","label_en":"Evidence","label_it":"Evidenza"},{"id":"finding","label_en":"Finding","label_it":"Finding"},{"id":"analysis","label_en":"Analysis","label_it":"Analisi"}],"statuses":[{"id":"in_progress","label_en":"In progress","label_it":"In progress"},{"id":"todo","label_en":"To do","label_it":"To do"},{"id":"suspended","label_en":"Suspended","label_it":"Suspended"},{"id":"done","label_en":"Done","label_it":"Done"}],"artifacts":[],"priorities":[{"value":3,"label_en":"Low","label_it":"Low"},{"value":2,"label_en":"Normal","label_it":"Normal"},{"value":1,"label_en":"High","label_it":"High"}]}', '2026-12-29T00:51:48', '2026-12-29T00:51:48');
INSERT INTO files (id, key, sha256, content, deleted_on) VALUES ('6ddf8f28-9132-49d8-85a5-95b1c0c5fb45', 'MJnTCN6WoqO/IO2Eub63S3bVzhwWqF9pIL9+3MERWLE=', 'LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=', NULL, NULL);
INSERT INTO files (id, key, sha256, content, deleted_on) VALUES ('8274b6d1-758c-42a7-81b9-1dda432dd449', 'TuJrbcCd+ML45yS4LX0xA9k/x+OViBpAl5Ti0jdhB7s=', 'LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=', NULL, NULL);
INSERT INTO files (id, key, sha256, content, deleted_on) VALUES ('43ce621a-6cf1-4b5e-b864-7eb07825ac31', '9HGG6Xc6SN/vEhfSvagnIdmW5gQkAQHybV6I1k5X8CA=', 'LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=', NULL, NULL);

INSERT INTO appointments (id, project_id, title, notes, url, day, start_time, end_time, repeat, repeat_until, skipped_days, created_at, updated_at) VALUES ('ap1', NULL, 'Weekly call', 'notes', 'https://example.com/call', '2026-12-07', '10:00', '11:00', 'weekly', '2027-03-01', '2026-12-21', '2026-12-01T09:00:00', '2026-12-01T09:00:00');

PRAGMA user_version = 7;
