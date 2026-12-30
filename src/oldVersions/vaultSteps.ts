/**
 * What each version changed in the data already saved. You do not need it to
 * understand the app: it runs once, on a vault of an older version.
 */
import type { Database, SqlValue } from 'sql.js'
import { formatLocalStamp, nowIso, parseStoredDate } from '../lib/formatDate'
import { fromBase64 } from '../lib/base64'
import { tr } from '../lib/i18n/tr'
import { parseVaultEntityConfig } from '../lib/vaultEntityConfig'
import { newFileKey } from '../vault/crypto'
import { renameOldNames } from './names'

type Step = (database: Database) => void

/** Before the tables become those of `schema.ts`, which would add the new ones, empty. */
export function prepareOldVault(database: Database, version: number): void {
  if (version < 3) renameOldNames(database)
  convertPriorities(database)
}

/** By version. They run on the tables of `schema.ts`, so they use its names. */
export const STEPS: Record<number, Step> = {
  1: repairOfficeArrivals,
  2: convertFirstVersions,
  3: orderBookPages,
  4: moveContentsToFiles,
}

const values = (database: Database, sql: string): SqlValue[][] => database.exec(sql)[0]?.values ?? []

/** Arrival times were shifted twice from local time to UTC. */
function repairOfficeArrivals(database: Database): void {
  const toLocal = (stored: string) => {
    const date = parseStoredDate(stored)
    return date ? formatLocalStamp(date) : stored
  }
  for (const [day, arrivedAt] of values(database, 'SELECT day, arrived_at FROM office_days')) {
    database.run('UPDATE office_days SET arrived_at = ? WHERE day = ?', [
      toLocal(toLocal(String(arrivedAt))),
      day,
    ])
  }
}

/* ---------- Version 2: everything saved up to 3.1.1 ---------- */

const CALENDAR_DAY = `[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]`

/**
 * Up to 3.1.1 each conversion left its own mark in `schema_flags`, instead of a
 * number for the whole vault. A vault can miss any of them.
 */
const OLD_STEPS: Record<string, Step> = {
  projects_account_optional_v1: (db) => {
    db.run(`UPDATE projects SET account_id = NULL WHERE account_id = ''`)
  },
  // The repository of a project became the first of its URLs.
  gitlab_url_to_entity_links_v1: (db) => {
    db.run(`
      INSERT INTO entity_links (id, owner_kind, owner_id, link_kind, value, created_at)
      SELECT 'lnk-mig-' || id, 'project', id, 'url', TRIM(gitlab_url), created_at
      FROM projects
      WHERE TRIM(COALESCE(gitlab_url, '')) != ''
        AND id NOT IN (
          SELECT owner_id FROM entity_links WHERE owner_kind = 'project' AND link_kind = 'url'
        )`)
  },
  // A day became the first moment of that day.
  calendar_datetime_v1: (db) => {
    for (const [table, columns] of [
      ['projects', ['start_date', 'end_date']],
      ['topics', ['start_date', 'end_date', 'due_at']],
      ['items', ['start_date', 'end_date', 'due_at']],
    ] as const) {
      for (const column of columns) {
        db.run(
          `UPDATE ${table} SET ${column} = ${column} || 'T00:00:00'
           WHERE ${column} GLOB '????-??-??'`,
        )
      }
    }
  },
  // Hot projects were in order of name.
  project_hot_sort_order_v1: (db) => {
    const hot = values(
      db,
      `SELECT id FROM projects WHERE hot != 0 AND archived = 0
       ORDER BY name COLLATE NOCASE, id`,
    )
    hot.forEach(([id], order) =>
      db.run('UPDATE projects SET hot_sort_order = ? WHERE id = ?', [order, id]),
    )
  },
  // Only a note with a day in its title is a Daily Note.
  notes_kind_quick_v1: (db) => {
    const daily = `(title GLOB '${CALENDAR_DAY} Daily Note' OR title GLOB '${CALENDAR_DAY} Quick Note')`
    db.run(`UPDATE notes SET kind = 'quick' WHERE kind = 'daily' AND NOT ${daily}`)
    db.run(`UPDATE notes SET kind = 'daily' WHERE ${daily}`)
  },
  // Topics had no stage: take the most advanced of their Items.
  template_dims_free_text_v1: (db) => {
    const rank = `CASE stage WHEN 'production' THEN 4 WHEN 'testing' THEN 3
      WHEN 'development' THEN 2 WHEN 'think' THEN 1 END`
    db.run(
      `UPDATE topics SET stage = (
         SELECT stage FROM items WHERE topic_id = topics.id AND ${rank} IS NOT NULL
         ORDER BY ${rank} DESC LIMIT 1
       ) WHERE COALESCE(stage, '') = ''`,
    )
  },
  // The time of an Item also counts for its Topic.
  time_entries_item_tema_stamp_v1: (db) => {
    db.run(
      `UPDATE time_entries
       SET topic_id = (SELECT NULLIF(topic_id, '') FROM items WHERE id = time_entries.item_id)
       WHERE item_id IS NOT NULL AND COALESCE(topic_id, '') = ''`,
    )
  },
  // The names of stages, types and statuses came from a template.
  workspace_entity_config_v1: (db) => {
    const [template] = values(
      db,
      `SELECT t.config_json FROM vault_settings s
       JOIN project_templates t ON t.id = s.default_project_template_id
       WHERE s.entity_config_json = ''`,
    )
    if (!template) return
    const config = parseVaultEntityConfig(String(template[0]))
    db.run('UPDATE vault_settings SET entity_config_json = ?', [JSON.stringify(config)])
  },
  // 1.2.1 wrote the end of an Item as its due date.
  item_end_date_split_v1: (db) => {
    db.run(
      `UPDATE items SET end_date = due_at, due_at = NULL
       WHERE status = 'done' AND COALESCE(end_date, '') = '' AND COALESCE(due_at, '') != ''`,
    )
    db.run(
      `UPDATE topics SET end_date = (SELECT MAX(end_date) FROM items WHERE topic_id = topics.id)
       WHERE COALESCE(end_date, '') = ''
         AND NOT EXISTS (SELECT 1 FROM items WHERE topic_id = topics.id AND status != 'done')`,
    )
  },
}

const PRIORITY_STEP = 'item_priority_123'

function doneSteps(database: Database): SqlValue[] {
  const flags = `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_flags'`
  if (!values(database, flags).length) return []
  return values(database, `SELECT key FROM schema_flags WHERE value = '1'`).flat()
}

/**
 * Now 1 is the top priority, 2 the default and 3 the lowest. The first versions
 * had a yes or no, then for a short time 0, 1 and 2 from the lowest. The old
 * column tells which, so this comes before the tables change.
 */
function convertPriorities(database: Database): void {
  if (doneSteps(database).includes(PRIORITY_STEP)) return
  // Of each column: its name and its default.
  const columns = values(database, `SELECT name, dflt_value FROM pragma_table_info('items')`)
  const priority = columns.find(([name]) => name === 'priority')
  if (priority) {
    const zeros = values(database, 'SELECT 1 FROM items WHERE priority = 0 LIMIT 1')
    if (priority[1] !== '0' && !zeros.length) return
    database.run('UPDATE items SET priority = 3 - priority WHERE priority IN (0, 1, 2)')
  } else if (columns.some(([name]) => name === 'top_priority')) {
    database.run('ALTER TABLE items RENAME COLUMN top_priority TO priority')
    database.run('UPDATE items SET priority = CASE WHEN priority != 0 THEN 1 ELSE 2 END')
  }
}

function convertFirstVersions(database: Database): void {
  const done = doneSteps(database)
  for (const [key, step] of Object.entries(OLD_STEPS)) {
    if (!done.includes(key)) step(database)
  }
  database.run(`UPDATE topics SET updated_at = created_at WHERE updated_at = ''`)
  // Without a config, these types had no phases on the Progress tile.
  database.run(
    `UPDATE projects SET config_json = '{"progress_phases":false}'
     WHERE config_json = '' AND project_type NOT IN ('software_dev', 'crm_delivery')`,
  )
}

/* ---------- Version 3 (it also renamed: see `names.ts`) ---------- */

/** The pages of a book had no order of their own: the oldest comes first. */
function orderBookPages(database: Database): void {
  database.run(
    `UPDATE book_pages SET sort_order = (
       SELECT COUNT(*) FROM book_pages p
       WHERE p.book_id = book_pages.book_id
         AND (p.created_at, p.rowid) < (book_pages.created_at, book_pages.rowid)
     ) WHERE book_id IS NOT NULL`,
  )
}

/**
 * Up to 4.0.0 a page could have no book. Those left go in one of their own, an
 * ordinary book. Not a step: 4.0.0 can still make some in the same vault, so it
 * runs each time a vault is opened, and does nothing when there are none.
 */
export function giveEveryPageABook(database: Database): void {
  const loose = 'book_id IS NULL OR book_id NOT IN (SELECT id FROM books)'
  const pages = values(
    database,
    `SELECT id FROM book_pages WHERE ${loose} ORDER BY sort_order, created_at, rowid`,
  )
  if (pages.length === 0) return
  const title = tr('Other pages')
  const [saved] = database.exec('SELECT id FROM books WHERE title = ?', [title])
  const book = saved?.values[0][0] ?? crypto.randomUUID()
  if (!saved) {
    const now = nowIso()
    database.run('INSERT INTO books (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)', [book, title, now, now])
  }
  for (const [page] of pages) {
    database.run(
      `UPDATE book_pages SET book_id = :book, chapter_id = NULL, sort_order = (
         SELECT COALESCE(MAX(sort_order) + 1, 0) FROM book_pages WHERE book_id = :book AND chapter_id IS NULL
       ) WHERE id = :page`,
      { ':book': book, ':page': page },
    )
  }
}

/* ---------- Version 4 ---------- */

/** What is inside a document was in its row, as base64. */
function moveContentsToFiles(database: Database): void {
  for (const table of [
    'project_documents',
    'note_documents',
    'book_page_documents',
    'entity_documents',
    'loose_documents',
  ]) {
    const old = `SELECT 1 FROM pragma_table_info('${table}') WHERE name = 'content_b64'`
    // The first versions did not have them all.
    if (!values(database, old).length) continue
    for (const [document] of values(database, `SELECT id FROM ${table}`)) {
      const content = database.exec(`SELECT content_b64 FROM ${table} WHERE id = ?`, [document])[0].values[0][0]
      const file = crypto.randomUUID()
      database.run('INSERT INTO files (id, key, content) VALUES (?, ?, ?)', [
        file,
        newFileKey(),
        decoded(String(content)),
      ])
      // Emptied at once: the next one goes in its room.
      database.run(`UPDATE ${table} SET file_id = ?, content_b64 = '' WHERE id = ?`, [file, document])
    }
    database.run(`ALTER TABLE ${table} DROP COLUMN content_b64`)
  }
}

/** One damaged document must not keep the whole vault closed: it stays as it is. */
function decoded(content: string): Uint8Array {
  try {
    return fromBase64(content)
  } catch {
    return new TextEncoder().encode(content)
  }
}
