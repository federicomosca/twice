import { getDatabase, persistDatabase } from './client'
import { getWorkspaceSettings, updateWorkspaceSettings } from './queries'
import type { WorkspaceSettings } from './types'
import {
  parseWorkspaceEntityConfig,
  serializeWorkspaceEntityConfig,
} from '../lib/workspaceEntityConfig'
import { tr } from '../lib/i18n/tr'

const FORMAT = 'twice-vault-settings'
const FORMAT_VERSION = 1

export type BackupTypeDef = {
  id: string
  label_en: string
  label_it: string
  sort_order: number
  builtin: boolean
}

export type BackupTemplate = {
  id: string
  name: string
  project_type: string
  builtin: boolean
  config_json: string
  created_at: string
  updated_at: string
}

export type SettingsBackup = {
  format: typeof FORMAT
  format_version: number
  exported_at: string
  settings: WorkspaceSettings
  project_type_defs: BackupTypeDef[]
  project_templates: BackupTemplate[]
}

function rowsOf(sql: string): Record<string, unknown>[] {
  const res = getDatabase().exec(sql)
  if (!res.length) return []
  const { columns, values } = res[0]!
  return values.map((row) =>
    Object.fromEntries(columns.map((c, i) => [c, row[i]])),
  )
}

/** Collect the vault's settings: workspace settings, project types, templates. */
export function buildSettingsBackup(): SettingsBackup {
  return {
    format: FORMAT,
    format_version: FORMAT_VERSION,
    exported_at: new Date().toISOString(),
    settings: getWorkspaceSettings(),
    project_type_defs: rowsOf(
      `SELECT id, label_en, label_it, sort_order, builtin
       FROM project_type_defs ORDER BY sort_order ASC, id ASC`,
    ).map((r) => ({
      id: String(r.id),
      label_en: String(r.label_en ?? ''),
      label_it: String(r.label_it ?? ''),
      sort_order: Number(r.sort_order ?? 0),
      builtin: Number(r.builtin ?? 0) === 1,
    })),
    project_templates: rowsOf(
      `SELECT id, name, project_type, builtin, config_json, created_at, updated_at
       FROM project_templates ORDER BY created_at ASC, id ASC`,
    ).map((r) => ({
      id: String(r.id),
      name: String(r.name ?? ''),
      project_type: String(r.project_type ?? 'software_dev'),
      builtin: Number(r.builtin ?? 0) === 1,
      config_json: String(r.config_json ?? ''),
      created_at: String(r.created_at ?? ''),
      updated_at: String(r.updated_at ?? ''),
    })),
  }
}

export function settingsBackupFilename(): string {
  return `twice-settings-${new Date().toISOString().slice(0, 10)}.json`
}

export function serializeSettingsBackup(backup: SettingsBackup): string {
  return JSON.stringify(backup, null, 2)
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function str(v: unknown, what: string): string {
  if (typeof v !== 'string') throw new Error(tr('Invalid settings file: {0}', what))
  return v
}

function bool(v: unknown, what: string): boolean {
  if (typeof v !== 'boolean') throw new Error(tr('Invalid settings file: {0}', what))
  return v
}

/** Parse + validate a settings backup. Throws a readable error; writes nothing. */
export function parseSettingsBackup(text: string): SettingsBackup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error(tr('Not a valid settings file (JSON expected)'))
  }
  if (!isObj(raw) || raw.format !== FORMAT) {
    throw new Error(tr('Not a TWICE settings backup'))
  }
  if (
    typeof raw.format_version !== 'number' ||
    raw.format_version > FORMAT_VERSION
  ) {
    throw new Error(tr('Settings file is from a newer version of the app'))
  }
  const s = raw.settings
  if (!isObj(s)) throw new Error(tr('Invalid settings file: settings'))
  const tplRaw = s.default_project_template_id
  const settings: WorkspaceSettings = {
    show_time_tracking: bool(s.show_time_tracking, 'show_time_tracking'),
    accounts_enabled: bool(s.accounts_enabled, 'accounts_enabled'),
    default_project_template_id:
      typeof tplRaw === 'string' && tplRaw.trim() ? tplRaw : null,
    nav_pipeline: bool(s.nav_pipeline, 'nav_pipeline'),
    nav_time: bool(s.nav_time, 'nav_time'),
    nav_learn: bool(s.nav_learn, 'nav_learn'),
    nav_accounts: bool(s.nav_accounts, 'nav_accounts'),
    nav_calendar: bool(s.nav_calendar, 'nav_calendar'),
    // Normalise through the parser so older / partial configs are accepted.
    entity_config_json: serializeWorkspaceEntityConfig(
      parseWorkspaceEntityConfig(str(s.entity_config_json, 'entity_config_json')),
    ),
  }

  const defsRaw = Array.isArray(raw.project_type_defs) ? raw.project_type_defs : []
  const project_type_defs: BackupTypeDef[] = defsRaw.map((d, i) => {
    if (!isObj(d)) throw new Error(tr('Invalid settings file: project type {0}', i + 1))
    return {
      id: str(d.id, 'project type id'),
      label_en: str(d.label_en, 'project type label'),
      label_it: str(d.label_it, 'project type label'),
      sort_order: typeof d.sort_order === 'number' ? d.sort_order : 0,
      builtin: d.builtin === true,
    }
  })

  const tplsRaw = Array.isArray(raw.project_templates) ? raw.project_templates : []
  const project_templates: BackupTemplate[] = tplsRaw.map((t, i) => {
    if (!isObj(t)) throw new Error(tr('Invalid settings file: template {0}', i + 1))
    const config_json = str(t.config_json, 'template config')
    try {
      JSON.parse(config_json)
    } catch {
      throw new Error(tr('Invalid settings file: template “{0}” config', String(t.name)))
    }
    return {
      id: str(t.id, 'template id'),
      name: str(t.name, 'template name'),
      project_type: str(t.project_type, 'template type'),
      builtin: t.builtin === true,
      config_json,
      created_at: str(t.created_at, 'template created_at'),
      updated_at: str(t.updated_at, 'template updated_at'),
    }
  })

  return {
    format: FORMAT,
    format_version: raw.format_version,
    exported_at: typeof raw.exported_at === 'string' ? raw.exported_at : '',
    settings,
    project_type_defs,
    project_templates,
  }
}

export type SettingsRestoreSummary = {
  typeDefs: number
  templates: number
}

/** Counts shown in the confirm dialog (built-in rows are never overwritten). */
export function summarizeSettingsBackup(
  backup: SettingsBackup,
): SettingsRestoreSummary {
  return {
    typeDefs: backup.project_type_defs.filter((d) => !d.builtin).length,
    templates: backup.project_templates.filter((t) => !t.builtin).length,
  }
}

function isBuiltinRow(table: string, id: string): boolean {
  const res = getDatabase().exec(
    `SELECT builtin FROM ${table} WHERE id = ?`,
    [id],
  )
  return Boolean(res.length && Number(res[0]!.values[0]?.[0] ?? 0) === 1)
}

/**
 * Restore: replaces the workspace settings row; merges project types and
 * templates by id. Built-in rows are never overwritten. A default template
 * that no longer exists is cleared.
 */
export function applySettingsBackup(
  backup: SettingsBackup,
): SettingsRestoreSummary {
  const db = getDatabase()
  for (const d of backup.project_type_defs) {
    if (d.builtin || isBuiltinRow('project_type_defs', d.id)) continue
    db.run(
      `INSERT INTO project_type_defs (id, label_en, label_it, sort_order, builtin)
       VALUES (:id, :en, :it, :sort, 0)
       ON CONFLICT(id) DO UPDATE SET
         label_en = excluded.label_en,
         label_it = excluded.label_it,
         sort_order = excluded.sort_order`,
      {
        ':id': d.id,
        ':en': d.label_en,
        ':it': d.label_it,
        ':sort': d.sort_order,
      },
    )
  }
  for (const t of backup.project_templates) {
    if (t.builtin || isBuiltinRow('project_templates', t.id)) continue
    db.run(
      `INSERT INTO project_templates
         (id, name, project_type, builtin, config_json, created_at, updated_at)
       VALUES (:id, :name, :type, 0, :cfg, :created, :updated)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         project_type = excluded.project_type,
         config_json = excluded.config_json,
         updated_at = excluded.updated_at`,
      {
        ':id': t.id,
        ':name': t.name,
        ':type': t.project_type,
        ':cfg': t.config_json,
        ':created': t.created_at,
        ':updated': t.updated_at,
      },
    )
  }
  const wanted = backup.settings.default_project_template_id
  const exists =
    wanted != null &&
    db.exec(`SELECT 1 FROM project_templates WHERE id = ?`, [wanted]).length > 0
  updateWorkspaceSettings({
    ...backup.settings,
    default_project_template_id: exists ? wanted : null,
  })
  persistDatabase()
  return summarizeSettingsBackup(backup)
}
