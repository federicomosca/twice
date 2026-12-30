import type { Database } from 'sql.js'

/** Fictional / non-sensitive demo data. Includes an internal account. */
export function seedDatabase(db: Database): void {
  const now = '2026-12-03T10:00:00'
  const day = (d: string, t = '09:00:00') => `${d}T${t}`

  db.run(
    `INSERT INTO accounts (id, name, active, notes, color, created_at) VALUES
      ('acc-nord', 'NORDCOOP', 1, 'Customer account — demo seed.', '#4f8f6e', :now),
      ('acc-blu', 'BLUFORGE', 1, 'Partner customer account.', '#3d6ea8', :now),
      ('acc-agri', 'AGRIVERDE', 1, '', '#c46a3a', :now),
      ('acc-int', 'INTERNAL', 1, 'Internal account (not a customer): tools, ISO, lab.', '#5c6b7a', :now)`,
    { ':now': now },
  )

  db.run(
    `INSERT INTO projects (
      id, account_id, name, summary, start_date, end_date, gitlab_url,
      hot, hot_sort_order, online, archived, crm, config_json, created_at
    ) VALUES
      ('prj-caa', 'acc-nord', 'Digital Campaign',
        'Campaign portal and digital channel integration.',
        '2026-09-01', NULL, 'https://gitlab.example.com/nordcoop/campagna-digitale',
        0, 0, 0, 0, 1, '', :now),
      ('prj-crm', 'acc-blu', 'CRM Marketing',
        'Marketing module on Dynamics — discovery and demo.',
        '2026-12-01', NULL, NULL,
        1, 0, 0, 0, 1, '', :now),
      ('prj-tim', 'acc-agri', 'TIM Integration',
        'Customer master sync toward TIM.',
        '2026-06-15', NULL, 'https://gitlab.example.com/agriverde/tim-sync',
        0, 0, 0, 0, 1, '{"progress_phases":false}', :now),
      ('prj-iso', 'acc-int', 'ISO Certification',
        'Internal project: documentation and audit.',
        '2026-01-10', NULL, NULL,
        0, 0, 0, 0, 0, '{"progress_phases":false}', :now)`,
    { ':now': now },
  )

  db.run(
    `INSERT INTO appointments (id, project_id, title, notes, url, day, start_time, end_time, repeat, created_at, updated_at) VALUES
      ('app-weekly', 'prj-crm', 'weekly call', 'Status and open questions.', 'https://meet.example.com/weekly', '2026-12-07', '10:00', '10:30', 'weekly', :now, :now),
      ('app-demo', 'prj-crm', 'demo with the customer', '', '', '2026-12-16', '15:00', '16:00', NULL, :now, :now)`,
    { ':now': now },
  )

  db.run(
    `INSERT INTO topics (id, project_id, title, notes, stage, start_date, end_date, due_at, created_at, updated_at) VALUES
      ('tem-sess1', 'prj-crm', 'first session',
        'Kickoff and first tasks toward demo.', 'development', '2026-12-08', NULL, '2026-12-12', :c1, :c1),
      ('tem-uat', 'prj-caa', 'UAT prep',
        'Environment checklist and UAT scripts.', 'testing', '2026-12-15', NULL, '2026-12-18', :c2, :c2),
      ('tem-mig', 'prj-caa', '365 migration', '', 'production', NULL, '2026-11-18', NULL, :c3, :c3),
      ('tem-sync', 'prj-tim', 'master-data sync sprint',
        'Field mapping and API retries.', 'development', '2026-12-01', NULL, '2026-12-05', :c4, :c4),
      ('tem-audit', 'prj-iso', 'audit prep',
        'Internal audit notes — fictional seed.', 'development', '2026-12-20', NULL, '2026-12-22', :c5, :c5)`,
    {
      ':c1': day('2026-12-03', '16:21:00'),
      ':c2': day('2026-11-20', '11:00:00'),
      ':c3': day('2026-11-05', '14:30:00'),
      ':c4': day('2026-10-15', '09:00:00'),
      ':c5': day('2026-11-01', '10:00:00'),
    },
  )

  type ItemRow = {
    id: string
    project_id: string
    topic_id: string | null
    title: string
    body: string
    status: string
    /** 1 = top, 2 = default, 3 = lowest */
    priority: number
    at: string
    updated?: string
    start_date?: string | null
    end_date?: string | null
    due_at?: string | null
    stage?: string | null
    crm_artifact?: string | null
    to_release?: boolean
  }

  const items: ItemRow[] = [
    {
      id: 'itm-mail',
      project_id: 'prj-crm',
      topic_id: 'tem-sess1',
      title: 'email server farm for new organization',
      body: 'Request organization creation and demo access.\n\nChecklist:\n- test environment\n- trial users',
      status: 'todo',
      priority: 1,
      at: day('2026-12-03', '16:27:00'),
      start_date: '2026-12-10',
      due_at: '2026-12-12',
    },
    {
      id: 'itm-app',
      project_id: 'prj-crm',
      topic_id: 'tem-sess1',
      title: 'build CRM Marketing app shell',
      body: 'First navigable shell: account → project → topic → Item.',
      status: 'todo',
      priority: 1,
      at: day('2026-12-03', '16:27:00'),
      updated: day('2026-12-03', '16:40:00'),
    },
    {
      id: 'itm-demo',
      project_id: 'prj-crm',
      topic_id: 'tem-sess1',
      title: 'prepare customer demo',
      body: '',
      status: 'todo',
      priority: 2,
      at: day('2026-12-03', '16:28:00'),
      start_date: '2026-12-15',
      due_at: '2026-12-12',
    },
    {
      id: 'itm-uat-script',
      project_id: 'prj-caa',
      topic_id: 'tem-uat',
      title: 'write UAT test scripts',
      body: 'Cover login, campaign, and publishing.',
      status: 'done',
      priority: 3,
      at: day('2026-11-21', '10:00:00'),
      updated: day('2026-11-28', '17:00:00'),
      end_date: '2026-11-28',
      stage: 'testing',
      crm_artifact: 'plugin',
      to_release: true,
    },
    {
      id: 'itm-uat-env',
      project_id: 'prj-caa',
      topic_id: 'tem-uat',
      title: 'align UAT environment',
      body: '',
      status: 'suspended',
      priority: 3,
      at: day('2026-11-22', '09:30:00'),
      updated: day('2026-11-25', '12:00:00'),
    },
    {
      id: 'itm-mig-plan',
      project_id: 'prj-caa',
      topic_id: 'tem-mig',
      title: '365 mailbox migration plan',
      body: 'Phases: inventory, pilot, cutover.',
      status: 'done',
      priority: 3,
      at: day('2026-11-06', '15:00:00'),
      updated: day('2026-11-18', '11:00:00'),
      end_date: '2026-11-18',
    },
    {
      id: 'itm-loose',
      project_id: 'prj-caa',
      topic_id: null,
      title: 'update campaign MoC summary',
      body: 'Project-root Item (no topic).',
      status: 'todo',
      priority: 2,
      at: day('2026-12-01', '08:00:00'),
    },
    {
      id: 'itm-map',
      project_id: 'prj-tim',
      topic_id: 'tem-sync',
      title: 'map TIM master-data fields',
      body: 'Tax ID, VAT, legal address.',
      status: 'done',
      priority: 3,
      at: day('2026-10-16', '10:00:00'),
      updated: day('2026-10-20', '16:00:00'),
      end_date: '2026-10-20',
      stage: 'development',
      crm_artifact: 'web_resource',
      to_release: true,
    },
    {
      id: 'itm-retry',
      project_id: 'prj-tim',
      topic_id: 'tem-sync',
      title: 'handle TIM API retries',
      body: '',
      status: 'todo',
      priority: 3,
      at: day('2026-10-18', '11:00:00'),
    },
    {
      id: 'itm-policy',
      project_id: 'prj-iso',
      topic_id: 'tem-audit',
      title: 'update internal security policy',
      body: 'Internal seed only — no real data.',
      status: 'todo',
      priority: 2,
      at: day('2026-11-02', '09:00:00'),
    },
  ]

  const stmt = db.prepare(
    `INSERT INTO items (
      id, project_id, topic_id, title, body, status,
      priority, source_item_id, start_at, end_at, start_date, end_date, due_at, created_at, updated_at,
      stage, crm_artifact, to_release
    ) VALUES (
      $id, $project_id, $topic_id, $title, $body, $status,
      $priority, NULL, $start_at, NULL, $start_date, $end_date, $due_at, $created_at, $updated_at,
      $stage, $crm_artifact, $to_release
    )`,
  )

  for (const item of items) {
    stmt.run({
      $id: item.id,
      $project_id: item.project_id,
      $topic_id: item.topic_id,
      $title: item.title,
      $body: item.body,
      $status: item.status,
      $priority: item.priority,
      $start_at: item.at,
      $start_date: item.start_date ?? null,
      $end_date: item.end_date ?? null,
      $due_at: item.due_at ?? null,
      $created_at: item.at,
      $updated_at: item.updated ?? item.at,
      $stage: item.stage ?? null,
      $crm_artifact: item.crm_artifact ?? null,
      $to_release: item.to_release ? 1 : 0,
    })
  }
  stmt.free()
}
