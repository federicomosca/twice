-- A small vault as Twice 0.1.0 saved it: its tables, and one or two made-up rows in each.

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#3d6ea8',
  created_at TEXT NOT NULL
);

CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  start_date TEXT,
  end_date TEXT,
  gitlab_url TEXT,
  hot INTEGER NOT NULL DEFAULT 0,
  online INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  crm INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE temi (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  stage TEXT CHECK (stage IS NULL OR stage IN ('sviluppo', 'collaudo', 'produzione')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  tema_id TEXT REFERENCES temi(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('todo', 'done', 'suspended')),
  item_type TEXT CHECK (item_type IS NULL OR item_type IN ('bug_fix', 'evo', 'cr')),
  top_priority INTEGER NOT NULL DEFAULT 0,
  source_item_id TEXT,
  start_at TEXT,
  end_at TEXT,
  due_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE time_entries (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE activity_events (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,
  item_id TEXT REFERENCES items(id) ON DELETE SET NULL,
  detail TEXT NOT NULL DEFAULT ''
);

CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  /** Optional legacy project link — unused in Notes UI. */
  project_id TEXT,
  /** daily = ordinary note / Daily Note; knowledge = flagged knowledge (listed under Notes). */
  kind TEXT NOT NULL DEFAULT 'knowledge' CHECK (kind IN ('daily', 'knowledge')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE lessons (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  source_item_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE sals (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE sal_entries (
  id TEXT PRIMARY KEY,
  sal_id TEXT NOT NULL REFERENCES sals(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  hot INTEGER NOT NULL DEFAULT 0,
  developments INTEGER NOT NULL DEFAULT 0,
  uat INTEGER NOT NULL DEFAULT 0,
  in_production INTEGER NOT NULL DEFAULT 0,
  closed INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#c9a227',
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(sal_id, project_id)
);

CREATE INDEX idx_projects_account ON projects(account_id);

CREATE INDEX idx_temi_project ON temi(project_id);

CREATE INDEX idx_items_project ON items(project_id);

CREATE INDEX idx_items_tema ON items(tema_id);

CREATE INDEX idx_items_status ON items(status);

CREATE INDEX idx_time_entries_item ON time_entries(item_id);

CREATE INDEX idx_time_entries_started ON time_entries(started_at);

CREATE INDEX idx_activity_at ON activity_events(at);

CREATE INDEX idx_notes_updated ON notes(updated_at);

CREATE INDEX idx_lessons_updated ON lessons(updated_at);

CREATE UNIQUE INDEX idx_sals_day ON sals(day);

CREATE INDEX idx_sals_updated ON sals(updated_at);

CREATE INDEX idx_sal_entries_sal ON sal_entries(sal_id);

CREATE INDEX idx_temi_stage ON temi(stage);

INSERT INTO accounts (id, name, active, notes, color, created_at) VALUES ('a1', 'Rossi & C.', 1, 'account note', '#aa3311', '2026-03-02T09:00:00');
INSERT INTO accounts (id, name, active, notes, color, created_at) VALUES ('a2', 'Bianchi', 1, '', '#118844', '2026-03-02T09:00:00');
INSERT INTO projects (id, account_id, name, summary, start_date, end_date, gitlab_url, hot, online, archived, crm, created_at) VALUES ('p1', 'a1', 'Sito web', 'summary', '2026-03-01', NULL, 'https://example.com/repo?a=1&b=2', 1, 0, 0, 1, '2026-03-02T09:00:00');
INSERT INTO projects (id, account_id, name, summary, start_date, end_date, gitlab_url, hot, online, archived, crm, created_at) VALUES ('p2', 'a2', 'Archivio', '', NULL, NULL, NULL, 0, 1, 1, 0, '2026-03-02T09:00:00');
INSERT INTO temi (id, project_id, title, notes, stage, created_at, updated_at) VALUES ('t1', 'p1', 'Login', 'topic note', 'sviluppo', '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO items (id, project_id, tema_id, title, body, status, item_type, top_priority, source_item_id, start_at, end_at, due_at, created_at, updated_at) VALUES ('i1', 'p1', 't1', 'Errore di accesso', '**body** with 😀', 'todo', 'bug_fix', 1, NULL, '2026-03-02T09:00:00', NULL, NULL, '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO items (id, project_id, tema_id, title, body, status, item_type, top_priority, source_item_id, start_at, end_at, due_at, created_at, updated_at) VALUES ('i2', 'p1', NULL, 'Quick', '', 'done', 'evo', 0, NULL, NULL, NULL, NULL, '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO items (id, project_id, tema_id, title, body, status, item_type, top_priority, source_item_id, start_at, end_at, due_at, created_at, updated_at) VALUES ('i3', 'p2', NULL, 'Sospeso', '', 'suspended', NULL, 0, 'i1', NULL, NULL, '2026-04-01', '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO time_entries (id, item_id, started_at, ended_at, note) VALUES ('e1', 'i1', '2026-03-02T09:00:00', '2026-03-02T10:30:00', 'worked');
INSERT INTO time_entries (id, item_id, started_at, ended_at, note) VALUES ('e2', 'i2', '2026-03-03T09:00:00', '2026-03-03T09:05:00', '');
INSERT INTO activity_events (id, at, kind, item_id, detail) VALUES ('v1', '2026-03-02T09:00:00', 'timer_start', 'i1', '');
INSERT INTO notes (id, title, body, project_id, kind, created_at, updated_at) VALUES ('n1', 'Riunione', 'note body', 'p1', 'daily', '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO notes (id, title, body, project_id, kind, created_at, updated_at) VALUES ('n2', 'Appunti', 'x', NULL, 'knowledge', '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO lessons (id, title, body, source_item_id, created_at, updated_at) VALUES ('l1', 'Imparato', 'lesson body', 'i1', '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO sals (id, day, title, body, created_at, updated_at) VALUES ('s1', '2026-03-02', 'SAL 1', 'progress body', '2026-03-02T09:00:00', '2026-03-02T09:00:00');
INSERT INTO sal_entries (id, sal_id, project_id, hot, developments, uat, in_production, closed, notes, color, sort_order) VALUES ('se1', 's1', 'p1', 1, 1, 0, 0, 0, 'entry note', '#c9a227', 0);
