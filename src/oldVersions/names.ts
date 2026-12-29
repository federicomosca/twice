/**
 * The names used up to 3.2.0, and what they are now. You do not need it to
 * understand the app: a vault, or a file of vault settings, saved by an older
 * version is given the new names once.
 */
import type { Database } from 'sql.js'
import { parseJsonObject } from '../lib/vaultEntityConfig'

const TABLES = {
  temi: 'topics',
  lessons: 'book_pages',
  sals: 'progress_reports',
  sal_entries: 'progress_entries',
  manual_pages: 'knowledge_pages',
  manual_page_topics: 'knowledge_page_topics',
  manual_fields: 'knowledge_fields',
  manual_templates: 'knowledge_templates',
  workspace_settings: 'vault_settings',
}

const COLUMNS = {
  tema_id: 'topic_id',
  tema_type: 'topic_type',
  sal_id: 'progress_report_id',
  manual_skipped: 'knowledge_skipped',
}

const STAGES: Record<string, string> = {
  sviluppo: 'development',
  collaudo: 'testing',
  produzione: 'production',
}

/** In the choices of a vault or of a project. */
const CONFIG_KEYS: Record<string, string> = {
  tema_due_dates: 'topic_due_dates',
  tema_priority: 'topic_priority',
  tema_custom_stage: 'topic_custom_stage',
  tema_custom_type: 'topic_custom_type',
  sal_phases: 'progress_phases',
}

/** In the links inside a text: `twice://<kind>/<id>`. */
const LINK_KINDS = { tema: 'topic', lesson: 'book-page', sal: 'progress-report' }

/** The choices of a vault or of a project, as JSON, with the new names. */
export function renameConfig(text: string): string {
  const config = parseJsonObject(text)
  if (Object.keys(config).length === 0) return text
  const renamed = Object.fromEntries(
    Object.entries(config).map(([key, value]) => [CONFIG_KEYS[key] ?? key, value]),
  )
  if (Array.isArray(renamed.stages)) {
    renamed.stages = renamed.stages.map((stage) =>
      stage && STAGES[stage.id] ? { ...stage, id: STAGES[stage.id] } : stage,
    )
  }
  return JSON.stringify(renamed)
}

/** Give a vault the new names. The oldest vaults do not have every table. */
export function renameOldNames(database: Database): void {
  const list = (sql: string) => (database.exec(sql)[0]?.values ?? []).map(([name]) => String(name))
  const tables = () =>
    list(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
  const columns = (table: string, where = '1') =>
    list(`SELECT name FROM pragma_table_info('${table}') WHERE ${where}`)

  const existing = tables()
  for (const [old, name] of Object.entries(TABLES)) {
    if (existing.includes(old)) database.run(`ALTER TABLE ${old} RENAME TO ${name}`)
  }

  // The tables still refuse the new values: their constraints change after this.
  database.run('PRAGMA ignore_check_constraints = ON')
  for (const table of tables()) {
    for (const column of columns(table)) {
      const name = COLUMNS[column as keyof typeof COLUMNS]
      if (name) database.run(`ALTER TABLE ${table} RENAME COLUMN ${column} TO ${name}`)
      if (column === 'owner_kind') {
        database.run(`UPDATE ${table} SET owner_kind = 'topic' WHERE owner_kind = 'tema'`)
      }
      if (column === 'stage') {
        for (const [old, stage] of Object.entries(STAGES)) {
          database.run(`UPDATE ${table} SET stage = ? WHERE stage = ?`, [stage, old])
        }
      }
      if (column === 'config_json' || column === 'entity_config_json') {
        for (const text of list(`SELECT DISTINCT ${column} FROM ${table} WHERE ${column} != ''`)) {
          database.run(`UPDATE ${table} SET ${column} = ? WHERE ${column} = ?`, [
            renameConfig(text),
            text,
          ])
        }
      }
    }
    for (const column of columns(table, `type = 'TEXT' AND name != 'content_b64'`)) {
      for (const [old, kind] of Object.entries(LINK_KINDS)) {
        database.run(
          `UPDATE ${table} SET ${column} = replace(${column}, $old, $new)
           WHERE instr(${column}, $old)`,
          { $old: `](twice://${old}/`, $new: `](twice://${kind}/` },
        )
      }
    }
  }
  database.run('PRAGMA ignore_check_constraints = OFF')
}
