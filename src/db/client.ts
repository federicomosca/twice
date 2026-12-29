import initSqlJs, {
  type Database,
  type SqlJsStatic,
  type SqlValue,
} from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import {
  DEFAULT_WORKSPACE_ID,
  LEGACY_STORAGE_KEY,
  getActiveWorkspaceId,
  loadWorkspaceRegistry,
  vaultStorageKey,
  wipeBrowserVaultStorage,
} from '../lib/workspaces'
import {
  clearSessionKey,
  clearVaultCryptoMeta,
  createCryptoFromPassword,
  decryptBlobWithPassword,
  decryptEncryptedDump,
  encryptPlainDump,
  getSessionKey,
  isVaultEncryptionEnabled,
  loadVaultCryptoMeta,
  looksLikeEncryptedVault,
  metaFromEncryptedBlob,
  parseEncryptedVaultBlob,
  saveVaultCryptoMeta,
  setSessionKey,
  unlockWithPassword,
  type VaultCryptoMeta,
} from '../lib/vaultCrypto'
import {
  defaultWorkspaceEntityConfig,
  entityConfigFromLegacyProjectConfig,
  parseWorkspaceEntityConfig,
  serializeWorkspaceEntityConfig,
} from '../lib/workspaceEntityConfig'
import {
  deleteDesktopVault,
  isDesktopApp,
  loadDesktopDbDump,
  saveDesktopDbDump,
} from './desktopStore'
import { repairDoubleUtcShiftedOfficeArrival } from '../lib/officeArrival'
import {
  defaultConfigForType,
  serializeProjectConfig,
} from '../lib/projectConfig'
import { DEFAULT_PROJECT_TYPES } from '../lib/projectTypes'
import { VaultUnreadableError, errorDetail } from '../lib/vaultErrors'
import { loadTimeTrackingUiPref } from '../lib/timeTrackingUiPref'
import { SCHEMA_SQL } from './schema'
import { seedDatabase } from './seed'
import { tr } from '../lib/i18n/tr'

/** user_version ≥ 1: office_days.arrived_at is local wall clock (not UTC-shifted). */
const OFFICE_ARRIVAL_WALL_CLOCK_USER_VERSION = 1

/**
 * Active vault localStorage key (workspace-scoped).
 * Legacy single-key `twice.sqlite.v5` is still read once for the default workspace.
 */
export function getStorageKey(workspaceId = getActiveWorkspaceId()): string {
  return vaultStorageKey(workspaceId)
}

/** @deprecated Prefer getStorageKey() — kept for export filenames. */
export const STORAGE_KEY = LEGACY_STORAGE_KEY

let SQL: SqlJsStatic | null = null
let db: Database | null = null
let activeVaultId: string | null = null
/** Serializes localStorage + desktop writes (incl. async AES-GCM). */
let persistChain: Promise<void> = Promise.resolve()
/** Encrypted dump waiting for password before openDatabase can finish. */
let pendingLockedDump: { workspaceId: string; ciphertext: string } | null =
  null

/** Why the last save failed; null when the latest changes are on disk. */
let persistError: string | null = null
const persistErrorListeners = new Set<() => void>()

function setPersistError(next: string | null): void {
  if (persistError === next) return
  persistError = next
  for (const listener of persistErrorListeners) listener()
}

/** Reason the latest changes are not saved, or null when they are. */
export function getPersistError(): string | null {
  return persistError
}

export function subscribePersistError(listener: () => void): () => void {
  persistErrorListeners.add(listener)
  return () => persistErrorListeners.delete(listener)
}

/** Vault whose data `getDatabase` returns; null when none is open. */
export function getOpenVaultId(): string | null {
  return db ? activeVaultId : null
}

const vaultSavedListeners = new Set<(workspaceId: string) => void>()

/** Called after each save that reached the disk. */
export function subscribeVaultSaved(
  listener: (workspaceId: string) => void,
): () => void {
  vaultSavedListeners.add(listener)
  return () => vaultSavedListeners.delete(listener)
}

export type OpenDatabaseResult = {
  /** First launch: no vault saved yet. Nothing is saved until the user starts. */
  firstLaunch: boolean
  workspaceId: string
  /** Vault is encrypted and no session key — show unlock UI. */
  locked?: boolean
}

export type OpenDatabaseOptions = {
  /** Open this workspace (defaults to registry active id). */
  workspaceId?: string
  /**
   * When no dump exists: wait for `startFirstVault` or an import before saving
   * (true), or save an empty vault right away (false).
   * Default: wait only for the default workspace.
   */
  welcomeIfEmpty?: boolean
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/**
 * Open a plaintext dump. Throws before anything else changes when the content
 * is not a readable database, so it can never replace a good vault.
 */
function openDump(sql: SqlJsStatic, b64: string): Database {
  let database: Database | null = null
  try {
    const bytes = base64ToUint8(b64.replace(/\s+/g, ''))
    // sql.js turns an empty buffer into a new, empty database.
    if (bytes.length === 0) throw new Error(tr('the file is empty'))
    database = new sql.Database(bytes)
    // SQLite reads lazily: the first query is what detects a damaged file.
    database.exec('SELECT count(*) FROM sqlite_master')
    database.run('PRAGMA foreign_keys = ON')
    applySchemaAndMigrate(database)
    return database
  } catch (err) {
    database?.close()
    throw new VaultUnreadableError(errorDetail(err))
  }
}

/** Additive column migrations for existing local dumps. */
function migrateSchema(database: Database): void {
  try {
    database.run('ALTER TABLE projects ADD COLUMN hot INTEGER NOT NULL DEFAULT 0')
  } catch {
    /* column already exists */
  }
  try {
    database.run(
      'ALTER TABLE projects ADD COLUMN archived INTEGER NOT NULL DEFAULT 0',
    )
  } catch {
    /* column already exists */
  }
  try {
    database.run(
      'ALTER TABLE projects ADD COLUMN online INTEGER NOT NULL DEFAULT 0',
    )
  } catch {
    /* column already exists */
  }
  try {
    database.run(
      'ALTER TABLE projects ADD COLUMN crm INTEGER NOT NULL DEFAULT 1',
    )
  } catch {
    /* column already exists */
  }
  try {
    database.run('ALTER TABLE projects ADD COLUMN gitlab_url TEXT')
  } catch {
    /* column already exists */
  }
  ensureProjectAccountOptional(database)
  ensureEntityLinksAndDocuments(database)
  ensureEntityLinkTitleColumn(database)
  ensureItemRelations(database)
  ensureNoteDocuments(database)
  migrateGitlabUrlToEntityLinks(database)
  migrateCalendarFieldsToDateTime(database)
  ensureProjectHotSortOrder(database)
  try {
    // Known non-CRM seed project
    database.run(`UPDATE projects SET crm = 0 WHERE id = 'prj-iso'`)
  } catch {
    /* ignore */
  }
  try {
    database.run('ALTER TABLE items ADD COLUMN source_item_id TEXT')
  } catch {
    /* column already exists */
  }
  try {
    database.run('ALTER TABLE items ADD COLUMN item_type TEXT')
  } catch {
    /* column already exists */
  }
  try {
    database.run('ALTER TABLE items ADD COLUMN crm_artifact TEXT')
  } catch {
    /* column already exists */
  }
  try {
    database.run('ALTER TABLE items ADD COLUMN stage TEXT')
  } catch {
    /* column already exists */
  }
  migrateItemPriorityColumn(database)
  try {
    database.run('ALTER TABLE notes ADD COLUMN project_id TEXT')
  } catch {
    /* column already exists */
  }
  ensureNoteKindColumn(database)
  expandNoteKindAllowQuestion(database)
  expandNoteKindAllowQuick(database)
  try {
    database.run('ALTER TABLE temi ADD COLUMN updated_at TEXT NOT NULL DEFAULT \'\'')
  } catch {
    /* column already exists */
  }
  try {
    database.run(
      `UPDATE temi SET updated_at = created_at WHERE updated_at IS NULL OR updated_at = ''`,
    )
  } catch {
    /* ignore */
  }
  ensureTemaStageColumn(database)
  migrateTemaStagesFromItems(database)
  expandTemaStageAllowThink(database)
  ensureTemaDueAtColumn(database)
  ensureTemaTypeColumn(database)
  ensureTemaPriorityColumn(database)
  expandItemTypeAllowAnalysis(database)
  try {
    database.run(
      `ALTER TABLE accounts ADD COLUMN color TEXT NOT NULL DEFAULT '#3d6ea8'`,
    )
  } catch {
    /* column already exists */
  }
  ensureDistinctAccountColors(database)
  ensureTimeEntriesTemaSupport(database)
  backfillTimeEntryTemaIds(database)
  migrateOfficeArrivalToWallClock(database)
  migrateProjectTypesAndTemplates(database)
  relaxTemplateDimensionChecks(database)
  try {
    database.run('ALTER TABLE items ADD COLUMN stage TEXT')
  } catch {
    /* column already exists */
  }
  ensureWorkspaceSettings(database)
  ensureWorkspaceEntityConfig(database)
  expandItemStatusInProgress(database)
  normalizeWorkspaceEntityLists(database)
  ensureSalThinkColumn(database)
  ensureOfficeLeaveColumn(database)
  ensureCalendarStartDateColumns(database)
  ensureEndDateColumns(database)
  // relaxTemplateDimensionChecks rebuilds temi without priority; restore it.
  ensureTemaPriorityColumn(database)
  // Last: earlier items-table rebuilds copy explicit columns and would drop it.
  ensureItemToReleaseColumn(database)
  ensureLessonBookColumn(database)
  ensureBookColorColumn(database)
  ensureDashboardHiddenColumns(database)
  ensureItemSortOrderColumn(database)
  // Last: earlier steps rebuild temi and items, which would drop its column.
  ensureEntityDocuments(database)
  ensureManual(database)
}

/**
 * Allow item status `in_progress` (To do / In progress / Done / Suspended).
 * Older dumps CHECK only todo|done|suspended.
 */
function expandItemStatusInProgress(database: Database): void {
  const FLAG = 'item_status_in_progress_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return
    if (!tableHasColumn(database, 'items', 'status')) {
      schemaFlagSet(database, FLAG, '1')
      return
    }

    database.run(`PRAGMA foreign_keys = OFF`)
    database.run(`
      CREATE TABLE items__status_v2 (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        tema_id TEXT REFERENCES temi(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL CHECK (
          status IN ('todo', 'in_progress', 'done', 'suspended')
        ),
        item_type TEXT,
        crm_artifact TEXT,
        priority INTEGER NOT NULL DEFAULT 2,
        source_item_id TEXT,
        start_at TEXT,
        end_at TEXT,
        due_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    const hasItemType = tableHasColumn(database, 'items', 'item_type')
    const hasArtifact = tableHasColumn(database, 'items', 'crm_artifact')
    const hasPriority = tableHasColumn(database, 'items', 'priority')
    const hasSource = tableHasColumn(database, 'items', 'source_item_id')
    const hasDue = tableHasColumn(database, 'items', 'due_at')
    database.run(`
      INSERT INTO items__status_v2 (
        id, project_id, tema_id, title, body, status,
        item_type, crm_artifact, priority, source_item_id,
        start_at, end_at, due_at, created_at, updated_at
      )
      SELECT
        id, project_id, tema_id, title, body, status,
        ${hasItemType ? 'item_type' : 'NULL'},
        ${hasArtifact ? 'crm_artifact' : 'NULL'},
        ${hasPriority ? 'priority' : '2'},
        ${hasSource ? 'source_item_id' : 'NULL'},
        start_at, end_at,
        ${hasDue ? 'due_at' : 'NULL'},
        created_at, updated_at
      FROM items
    `)
    database.run(`DROP TABLE items`)
    database.run(`ALTER TABLE items__status_v2 RENAME TO items`)
    database.run(
      `CREATE INDEX IF NOT EXISTS idx_items_project ON items(project_id)`,
    )
    database.run(`CREATE INDEX IF NOT EXISTS idx_items_tema ON items(tema_id)`)
    database.run(
      `CREATE INDEX IF NOT EXISTS idx_items_status ON items(status)`,
    )
    database.run(`PRAGMA foreign_keys = ON`)
    schemaFlagSet(database, FLAG, '1')
  } catch {
    try {
      database.run(`PRAGMA foreign_keys = ON`)
    } catch {
      /* ignore */
    }
  }
}

/** Persist pinned type/status/priority lists onto workspace entity_config_json. */
function normalizeWorkspaceEntityLists(database: Database): void {
  const FLAG = 'entity_canonical_lists_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return
    if (!tableHasColumn(database, 'workspace_settings', 'entity_config_json')) {
      schemaFlagSet(database, FLAG, '1')
      return
    }
    const row = database.exec(
      `SELECT entity_config_json FROM workspace_settings WHERE id = 1 LIMIT 1`,
    )
    const raw =
      row.length && row[0]!.values.length
        ? String(row[0]!.values[0]![0] ?? '')
        : ''
    const next = serializeWorkspaceEntityConfig(
      parseWorkspaceEntityConfig(raw),
    )
    database.run(
      `UPDATE workspace_settings SET entity_config_json = :cfg WHERE id = 1`,
      { ':cfg': next },
    )
    schemaFlagSet(database, FLAG, '1')
  } catch {
    /* ignore */
  }
}

/** Team dashboard opt-out flag. Older vaults get 0: everything is shown. */
function ensureDashboardHiddenColumns(database: Database): void {
  // Everything is on the dashboard unless hidden, so older vaults show all.
  for (const table of ['temi', 'items']) {
    if (tableHasColumn(database, table, 'dashboard_hidden')) continue
    database.run(
      `ALTER TABLE ${table} ADD COLUMN dashboard_hidden INTEGER NOT NULL DEFAULT 0`,
    )
  }
}

/** Manual order of Items (additive; older vaults start unordered). */
function ensureItemSortOrderColumn(database: Database): void {
  if (tableHasColumn(database, 'items', 'sort_order')) return
  database.run(`ALTER TABLE items ADD COLUMN sort_order INTEGER`)
}

/** Lessons can be grouped in a Book (additive column on existing vaults). */
function ensureLessonBookColumn(database: Database): void {
  if (tableHasColumn(database, 'lessons', 'book_id')) return
  try {
    database.run('ALTER TABLE lessons ADD COLUMN book_id TEXT')
  } catch {
    /* column already exists */
  }
}

/** Each Book has its own spine colour (additive column on existing vaults). */
function ensureBookColorColumn(database: Database): void {
  if (tableHasColumn(database, 'books', 'color')) return
  try {
    database.run('ALTER TABLE books ADD COLUMN color TEXT')
  } catch {
    /* column already exists */
  }
}

/** SAL phase Think (before DEV) — additive column on existing vaults. */
function ensureSalThinkColumn(database: Database): void {
  if (tableHasColumn(database, 'sal_entries', 'think')) return
  try {
    database.run(
      'ALTER TABLE sal_entries ADD COLUMN think INTEGER NOT NULL DEFAULT 0',
    )
  } catch {
    /* column already exists */
  }
}

/** Time until leaving chosen for that day; NULL follows Settings. */
function ensureOfficeLeaveColumn(database: Database): void {
  if (tableHasColumn(database, 'office_days', 'leave_minutes')) return
  try {
    database.run('ALTER TABLE office_days ADD COLUMN leave_minutes INTEGER')
  } catch {
    /* column already exists */
  }
}

/**
 * Single-row workspace_settings. Seeds from the legacy app time-track pref once
 * per vault, then workspace settings own show/hide for Time UI.
 */
function ensureWorkspaceSettings(database: Database): void {
  const FLAG = 'workspace_settings_v1'
  try {
    ensureSchemaFlagsTable(database)
    database.run(`
      CREATE TABLE IF NOT EXISTS workspace_settings (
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
      )
    `)

    const existing = database.exec(
      `SELECT id FROM workspace_settings WHERE id = 1 LIMIT 1`,
    )
    const hasRow =
      existing.length > 0 && existing[0]!.values.length > 0

    if (!hasRow) {
      const showTime =
        schemaFlagGet(database, FLAG) === '1'
          ? 1
          : loadTimeTrackingUiPref()
            ? 1
            : 0
      database.run(
        `INSERT INTO workspace_settings (
          id, show_time_tracking, accounts_enabled, default_project_template_id,
          nav_pipeline, nav_time, nav_learn, nav_accounts, nav_calendar
        ) VALUES (
          1, :show_time, 1, NULL, 1, :show_time, 1, 1, 1
        )`,
        { ':show_time': showTime },
      )
    }

    schemaFlagSet(database, FLAG, '1')
  } catch {
    /* ignore — schema already migrated */
  }
}

/**
 * Repair office arrival times that were stored via a double local→UTC shift
 * (`fromDatetimeLocalValue` in the dialog and again in upsert). Converts each
 * `arrived_at` UTC wall → local wall twice, then bumps `PRAGMA user_version`.
 */
function migrateOfficeArrivalToWallClock(database: Database): void {
  let version = 0
  try {
    const stmt = database.prepare('PRAGMA user_version')
    if (stmt.step()) {
      const row = stmt.get()
      version = Number(row[0] ?? 0)
    }
    stmt.free()
  } catch {
    return
  }
  if (version >= OFFICE_ARRIVAL_WALL_CLOCK_USER_VERSION) return

  try {
    const exists = database.prepare(
      `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'office_days'`,
    )
    const hasTable = exists.step()
    exists.free()
    if (hasTable) {
      const read = database.prepare(
        `SELECT day, arrived_at FROM office_days`,
      )
      const updates: Array<{ day: string; arrived_at: string }> = []
      while (read.step()) {
        const row = read.getAsObject() as {
          day?: string
          arrived_at?: string
        }
        const day = String(row.day ?? '')
        const arrived_at = String(row.arrived_at ?? '')
        if (!day || !arrived_at) continue
        const repaired = repairDoubleUtcShiftedOfficeArrival(arrived_at)
        if (repaired !== arrived_at) {
          updates.push({ day, arrived_at: repaired })
        }
      }
      read.free()
      for (const u of updates) {
        database.run(
          `UPDATE office_days SET arrived_at = :arrived_at WHERE day = :day`,
          { ':day': u.day, ':arrived_at': u.arrived_at },
        )
      }
    }
  } catch {
    /* table missing or dump incompatible — still bump version below */
  }

  try {
    database.run(`PRAGMA user_version = ${OFFICE_ARRIVAL_WALL_CLOCK_USER_VERSION}`)
  } catch {
    /* ignore */
  }
}

function tableHasColumn(
  database: Database,
  table: string,
  column: string,
): boolean {
  const stmt = database.prepare(`PRAGMA table_info(${table})`)
  let found = false
  while (stmt.step()) {
    const row = stmt.getAsObject() as { name?: string }
    if (String(row.name) === column) {
      found = true
      break
    }
  }
  stmt.free()
  return found
}

/** Existing local dumps keep the old temi table; add stage before any query uses it. */
function ensureTemaStageColumn(database: Database): void {
  if (!tableHasColumn(database, 'temi', 'stage')) {
    database.run('ALTER TABLE temi ADD COLUMN stage TEXT')
  }
  try {
    database.run('CREATE INDEX IF NOT EXISTS idx_temi_stage ON temi(stage)')
  } catch {
    /* ignore */
  }
}

/**
 * Fresh schemas CHECK stage without 'think'. Rebuild once so Think inserts work.
 * DBs that got stage via ALTER (no CHECK) are unchanged but still flagged.
 */
function expandTemaStageAllowThink(database: Database): void {
  const FLAG = 'tema_stage_think_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return
    if (!tableHasColumn(database, 'temi', 'stage')) {
      schemaFlagSet(database, FLAG, '1')
      return
    }

    database.run(`PRAGMA foreign_keys = OFF`)
    database.run(`
      CREATE TABLE temi__stage_v2 (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        stage TEXT CHECK (
          stage IS NULL OR stage IN ('think', 'sviluppo', 'collaudo', 'produzione')
        ),
        tema_type TEXT CHECK (
          tema_type IS NULL OR tema_type IN ('bug_fix', 'evo', 'cr', 'analysis', 'mixed')
        ),
        due_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT ''
      )
    `)
    const hasTemaType = tableHasColumn(database, 'temi', 'tema_type')
    const hasDueAt = tableHasColumn(database, 'temi', 'due_at')
    database.run(`
      INSERT INTO temi__stage_v2 (
        id, project_id, title, notes, stage, tema_type, due_at, created_at, updated_at
      )
      SELECT
        id, project_id, title, notes, stage,
        ${hasTemaType ? 'tema_type' : 'NULL'},
        ${hasDueAt ? 'due_at' : 'NULL'},
        created_at, updated_at
      FROM temi
    `)
    database.run(`DROP TABLE temi`)
    database.run(`ALTER TABLE temi__stage_v2 RENAME TO temi`)
    database.run(`CREATE INDEX IF NOT EXISTS idx_temi_project ON temi(project_id)`)
    database.run(`CREATE INDEX IF NOT EXISTS idx_temi_stage ON temi(stage)`)
    database.run(`CREATE INDEX IF NOT EXISTS idx_temi_due ON temi(due_at)`)
    database.run(`PRAGMA foreign_keys = ON`)
    schemaFlagSet(database, FLAG, '1')
  } catch {
    try {
      database.run(`PRAGMA foreign_keys = ON`)
    } catch {
      /* ignore */
    }
    /* ignore — already migrated or incompatible dump */
  }
}

/** Due date on Tema (YYYY-MM-DD) for the Calendar view. */
function ensureTemaDueAtColumn(database: Database): void {
  if (!tableHasColumn(database, 'temi', 'due_at')) {
    database.run('ALTER TABLE temi ADD COLUMN due_at TEXT')
  }
  try {
    database.run('CREATE INDEX IF NOT EXISTS idx_temi_due ON temi(due_at)')
  } catch {
    /* ignore */
  }
}

/**
 * Calendar start day (YYYY-MM-DD) on Tema and Item (first time track).
 * Item start_at / end_at stay work timestamps.
 */
function ensureCalendarStartDateColumns(database: Database): void {
  if (tableHasColumn(database, 'temi', 'id') && !tableHasColumn(database, 'temi', 'start_date')) {
    database.run('ALTER TABLE temi ADD COLUMN start_date TEXT')
  }
  if (tableHasColumn(database, 'items', 'id') && !tableHasColumn(database, 'items', 'start_date')) {
    database.run('ALTER TABLE items ADD COLUMN start_date TEXT')
  }
  try {
    database.run('CREATE INDEX IF NOT EXISTS idx_temi_start_date ON temi(start_date)')
  } catch {
    /* ignore */
  }
  try {
    database.run('CREATE INDEX IF NOT EXISTS idx_items_due ON items(due_at)')
  } catch {
    /* ignore */
  }
  try {
    database.run(
      'CREATE INDEX IF NOT EXISTS idx_items_start_date ON items(start_date)',
    )
  } catch {
    /* ignore */
  }
}

/**
 * Calendar end day (YYYY-MM-DD): item Done, or Tema when every child is Done.
 * One-shot: 1.2.1 stored that stamp in item.due_at — move it to end_date so
 * due can be a separate manual field again.
 */
function ensureEndDateColumns(database: Database): void {
  if (tableHasColumn(database, 'temi', 'id') && !tableHasColumn(database, 'temi', 'end_date')) {
    database.run('ALTER TABLE temi ADD COLUMN end_date TEXT')
  }
  if (tableHasColumn(database, 'items', 'id') && !tableHasColumn(database, 'items', 'end_date')) {
    database.run('ALTER TABLE items ADD COLUMN end_date TEXT')
  }
  migrateItemEndDateFromDue(database)
}

function migrateItemEndDateFromDue(database: Database): void {
  const FLAG = 'item_end_date_split_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return
    if (
      !tableHasColumn(database, 'items', 'due_at') ||
      !tableHasColumn(database, 'items', 'end_date')
    ) {
      schemaFlagSet(database, FLAG, '1')
      return
    }
    database.run(`
      UPDATE items
      SET end_date = due_at, due_at = NULL
      WHERE status = 'done'
        AND (end_date IS NULL OR end_date = '')
        AND due_at IS NOT NULL AND due_at != ''
    `)
    if (tableHasColumn(database, 'temi', 'end_date')) {
      database.run(`
        UPDATE temi
        SET end_date = (
          SELECT MAX(i.end_date) FROM items i
          WHERE i.tema_id = temi.id
            AND i.status = 'done'
            AND i.end_date IS NOT NULL AND i.end_date != ''
        )
        WHERE (end_date IS NULL OR end_date = '')
          AND EXISTS (SELECT 1 FROM items i WHERE i.tema_id = temi.id)
          AND NOT EXISTS (
            SELECT 1 FROM items i WHERE i.tema_id = temi.id AND i.status != 'done'
          )
      `)
    }
    schemaFlagSet(database, FLAG, '1')
  } catch {
    /* ignore */
  }
}

/** Optional Tema type (Bug fix / Evo / CR / Analysis; Mixed legacy only). */
function ensureTemaTypeColumn(database: Database): void {
  if (!tableHasColumn(database, 'temi', 'tema_type')) {
    database.run('ALTER TABLE temi ADD COLUMN tema_type TEXT')
  }
}

/** Tema priority (1|2|3) — inherited by new items when workspace enables it. */
function ensureTemaPriorityColumn(database: Database): void {
  if (tableHasColumn(database, 'temi', 'priority')) return
  try {
    database.run(
      'ALTER TABLE temi ADD COLUMN priority INTEGER NOT NULL DEFAULT 2',
    )
  } catch {
    /* column already exists */
  }
}

/**
 * Workspace entity_config_json — stages/types/statuses live here (no Templates).
 * Seeds from software_dev defaults or the workspace default template if present.
 */
function ensureWorkspaceEntityConfig(database: Database): void {
  const FLAG = 'workspace_entity_config_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (!tableHasColumn(database, 'workspace_settings', 'entity_config_json')) {
      database.run(
        `ALTER TABLE workspace_settings ADD COLUMN entity_config_json TEXT NOT NULL DEFAULT ''`,
      )
    }
    if (schemaFlagGet(database, FLAG) === '1') return

    let seed = serializeWorkspaceEntityConfig(defaultWorkspaceEntityConfig())
    try {
      const row = database.exec(
        `SELECT default_project_template_id, entity_config_json
         FROM workspace_settings WHERE id = 1 LIMIT 1`,
      )
      if (row.length && row[0]!.values.length) {
        const vals = row[0]!.values[0]!
        const existing = String(vals[1] ?? '').trim()
        if (existing) {
          schemaFlagSet(database, FLAG, '1')
          return
        }
        const tplId = vals[0] == null ? '' : String(vals[0]).trim()
        if (tplId) {
          const safeId = tplId.replace(/'/g, "''")
          const tpl = database.exec(
            `SELECT config_json, project_type FROM project_templates
             WHERE id = '${safeId}' LIMIT 1`,
          )
          if (tpl.length && tpl[0]!.values.length) {
            const cfg = String(tpl[0]!.values[0]![0] ?? '')
            const typeId = String(tpl[0]!.values[0]![1] ?? 'software_dev')
            seed = serializeWorkspaceEntityConfig(
              entityConfigFromLegacyProjectConfig(cfg, typeId),
            )
          }
        }
      }
    } catch {
      /* use defaults */
    }

    database.run(
      `UPDATE workspace_settings SET entity_config_json = :cfg WHERE id = 1`,
      { ':cfg': seed },
    )
    schemaFlagSet(database, FLAG, '1')
  } catch {
    /* ignore */
  }
}

/**
 * Fresh schemas CHECK item_type without 'analysis'. Rebuild once so Analysis inserts work.
 * DBs that got item_type via ALTER (no CHECK) are unchanged but still flagged.
 */
function expandItemTypeAllowAnalysis(database: Database): void {
  const FLAG = 'item_type_analysis_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return
    if (!tableHasColumn(database, 'items', 'item_type')) {
      schemaFlagSet(database, FLAG, '1')
      return
    }

    database.run(`PRAGMA foreign_keys = OFF`)
    database.run(`
      CREATE TABLE items__type_v2 (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        tema_id TEXT REFERENCES temi(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL CHECK (status IN ('todo', 'done', 'suspended')),
        item_type TEXT CHECK (
          item_type IS NULL OR item_type IN ('bug_fix', 'evo', 'cr', 'analysis')
        ),
        crm_artifact TEXT,
        priority INTEGER NOT NULL DEFAULT 2,
        source_item_id TEXT,
        start_at TEXT,
        end_at TEXT,
        due_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    database.run(`
      INSERT INTO items__type_v2 (
        id, project_id, tema_id, title, body, status,
        item_type, crm_artifact, priority, source_item_id,
        start_at, end_at, due_at, created_at, updated_at
      )
      SELECT
        id, project_id, tema_id, title, body, status,
        item_type, crm_artifact, priority, source_item_id,
        start_at, end_at, due_at, created_at, updated_at
      FROM items
    `)
    database.run(`DROP TABLE items`)
    database.run(`ALTER TABLE items__type_v2 RENAME TO items`)
    database.run(`CREATE INDEX IF NOT EXISTS idx_items_project ON items(project_id)`)
    database.run(`CREATE INDEX IF NOT EXISTS idx_items_tema ON items(tema_id)`)
    database.run(`CREATE INDEX IF NOT EXISTS idx_items_status ON items(status)`)
    database.run(`PRAGMA foreign_keys = ON`)
    schemaFlagSet(database, FLAG, '1')
  } catch {
    try {
      database.run(`PRAGMA foreign_keys = ON`)
    } catch {
      /* ignore */
    }
    /* ignore — already migrated or incompatible dump */
  }
}

/**
 * Allow time entries on Tema as well as Item.
 * Existing dumps keep NOT NULL item_id — rebuild the table once.
 */
function ensureTimeEntriesTemaSupport(database: Database): void {
  ensureSchemaFlagsTable(database)
  const FLAG = 'time_entries_tema_v1'
  if (schemaFlagGet(database, FLAG) === '1') {
    if (!tableHasColumn(database, 'time_entries', 'tema_id')) {
      // Flag set but column missing (corrupt) — fall through.
    } else {
      try {
        database.run(
          'CREATE INDEX IF NOT EXISTS idx_time_entries_tema ON time_entries(tema_id)',
        )
      } catch {
        /* ignore */
      }
      return
    }
  }
  try {
    database.run(`
      CREATE TABLE IF NOT EXISTS time_entries__tema_mig (
        id TEXT PRIMARY KEY,
        item_id TEXT REFERENCES items(id) ON DELETE CASCADE,
        tema_id TEXT REFERENCES temi(id) ON DELETE CASCADE,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        note TEXT NOT NULL DEFAULT '',
        CHECK (item_id IS NOT NULL OR tema_id IS NOT NULL)
      )
    `)
    if (tableHasColumn(database, 'time_entries', 'tema_id')) {
      database.run(`
        INSERT OR IGNORE INTO time_entries__tema_mig
          (id, item_id, tema_id, started_at, ended_at, note)
        SELECT id, item_id, tema_id, started_at, ended_at, note FROM time_entries
      `)
    } else {
      database.run(`
        INSERT OR IGNORE INTO time_entries__tema_mig
          (id, item_id, tema_id, started_at, ended_at, note)
        SELECT id, item_id, NULL, started_at, ended_at, note FROM time_entries
      `)
    }
    database.run('DROP TABLE IF EXISTS time_entries')
    database.run('ALTER TABLE time_entries__tema_mig RENAME TO time_entries')
    database.run(
      'CREATE INDEX IF NOT EXISTS idx_time_entries_item ON time_entries(item_id)',
    )
    database.run(
      'CREATE INDEX IF NOT EXISTS idx_time_entries_tema ON time_entries(tema_id)',
    )
    database.run(
      'CREATE INDEX IF NOT EXISTS idx_time_entries_started ON time_entries(started_at)',
    )
    schemaFlagSet(database, FLAG, '1')
  } catch {
    /* ignore — leave existing table */
  }
}

/** Stamp parent Tema on item time entries that only stored item_id. */
function backfillTimeEntryTemaIds(database: Database): void {
  const FLAG = 'time_entries_item_tema_stamp_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return
    if (!tableHasColumn(database, 'time_entries', 'tema_id')) {
      schemaFlagSet(database, FLAG, '1')
      return
    }
    database.run(`
      UPDATE time_entries
      SET tema_id = (
        SELECT items.tema_id FROM items WHERE items.id = time_entries.item_id
      )
      WHERE item_id IS NOT NULL
        AND (tema_id IS NULL OR tema_id = '')
        AND EXISTS (
          SELECT 1 FROM items
          WHERE items.id = time_entries.item_id
            AND items.tema_id IS NOT NULL
            AND items.tema_id != ''
        )
    `)
    schemaFlagSet(database, FLAG, '1')
  } catch {
    /* ignore */
  }
}

/**
 * Allow projects.account_id to be NULL (optional Account) and SET NULL on
 * account delete. Older dumps used NOT NULL + ON DELETE CASCADE.
 */
function ensureProjectAccountOptional(database: Database): void {
  const FLAG = 'projects_account_optional_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return
    if (!tableHasColumn(database, 'projects', 'account_id')) {
      schemaFlagSet(database, FLAG, '1')
      return
    }

    database.run(`PRAGMA foreign_keys = OFF`)
    database.run(`
      CREATE TABLE projects__account_opt (
        id TEXT PRIMARY KEY,
        account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
        name TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        start_date TEXT,
        end_date TEXT,
        gitlab_url TEXT,
        hot INTEGER NOT NULL DEFAULT 0,
        hot_sort_order INTEGER NOT NULL DEFAULT 0,
        online INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0,
        crm INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      )
    `)
    const hasHotSort = tableHasColumn(database, 'projects', 'hot_sort_order')
    const hasOnline = tableHasColumn(database, 'projects', 'online')
    const hasArchived = tableHasColumn(database, 'projects', 'archived')
    const hasCrm = tableHasColumn(database, 'projects', 'crm')
    const hasGitlab = tableHasColumn(database, 'projects', 'gitlab_url')
    const hasHot = tableHasColumn(database, 'projects', 'hot')
    database.run(`
      INSERT INTO projects__account_opt (
        id, account_id, name, summary, start_date, end_date, gitlab_url,
        hot, hot_sort_order, online, archived, crm, created_at
      )
      SELECT
        id,
        NULLIF(account_id, ''),
        name,
        summary,
        start_date,
        end_date,
        ${hasGitlab ? 'gitlab_url' : 'NULL'},
        ${hasHot ? 'hot' : '0'},
        ${hasHotSort ? 'hot_sort_order' : '0'},
        ${hasOnline ? 'online' : '0'},
        ${hasArchived ? 'archived' : '0'},
        ${hasCrm ? 'crm' : '1'},
        created_at
      FROM projects
    `)
    database.run(`DROP TABLE projects`)
    database.run(`ALTER TABLE projects__account_opt RENAME TO projects`)
    database.run(
      `CREATE INDEX IF NOT EXISTS idx_projects_account ON projects(account_id)`,
    )
    database.run(`PRAGMA foreign_keys = ON`)
    schemaFlagSet(database, FLAG, '1')
  } catch {
    try {
      database.run(`PRAGMA foreign_keys = ON`)
    } catch {
      /* ignore */
    }
    /* ignore — already migrated or incompatible dump */
  }
}

/** Tables for URLs/paths + project document import (also in SCHEMA_SQL). */
function ensureEntityLinksAndDocuments(database: Database): void {
  try {
    database.run(`
      CREATE TABLE IF NOT EXISTS entity_links (
        id TEXT PRIMARY KEY,
        owner_kind TEXT NOT NULL CHECK (owner_kind IN ('project', 'tema', 'item')),
        owner_id TEXT NOT NULL,
        link_kind TEXT NOT NULL CHECK (link_kind IN ('url', 'path')),
        value TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )
    `)
    database.run(`
      CREATE INDEX IF NOT EXISTS idx_entity_links_owner
        ON entity_links(owner_kind, owner_id, link_kind, sort_order)
    `)
  } catch {
    /* ignore */
  }
  try {
    database.run(`
      CREATE TABLE IF NOT EXISTS project_documents (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        mime TEXT NOT NULL DEFAULT 'application/octet-stream',
        content_b64 TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )
    `)
    database.run(`
      CREATE INDEX IF NOT EXISTS idx_project_documents_project
        ON project_documents(project_id)
    `)
  } catch {
    /* ignore */
  }
}

/** Documents imported into notes (also in SCHEMA_SQL). */
function ensureNoteDocuments(database: Database): void {
  try {
    database.run(`
      CREATE TABLE IF NOT EXISTS note_documents (
        id TEXT PRIMARY KEY,
        note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        mime TEXT NOT NULL DEFAULT 'application/octet-stream',
        content_b64 TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )
    `)
    database.run(`
      CREATE INDEX IF NOT EXISTS idx_note_documents_note
        ON note_documents(note_id)
    `)
  } catch {
    /* ignore */
  }
}

/** Knowledge of the projects (also in SCHEMA_SQL). */
function ensureManual(database: Database): void {
  database.run(`
    CREATE TABLE IF NOT EXISTS manual_pages (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `)
  database.run(`
    CREATE INDEX IF NOT EXISTS idx_manual_pages_project
      ON manual_pages(project_id)
  `)
  database.run(`
    CREATE TABLE IF NOT EXISTS manual_fields (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL DEFAULT '',
      value TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    )
  `)
  database.run(`
    CREATE TABLE IF NOT EXISTS manual_page_topics (
      page_id TEXT NOT NULL REFERENCES manual_pages(id) ON DELETE CASCADE,
      tema_id TEXT NOT NULL,
      PRIMARY KEY (page_id, tema_id)
    )
  `)
  database.run(`
    CREATE TABLE IF NOT EXISTS manual_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      content TEXT NOT NULL
    )
  `)
  if (!tableHasColumn(database, 'temi', 'manual_skipped')) {
    database.run(`ALTER TABLE temi ADD COLUMN manual_skipped INTEGER`)
  }
}

/** Documents of Topics and Items (also in SCHEMA_SQL), and their on/off choice. */
function ensureEntityDocuments(database: Database): void {
  database.run(`
    CREATE TABLE IF NOT EXISTS entity_documents (
      id TEXT PRIMARY KEY,
      owner_kind TEXT NOT NULL CHECK (owner_kind IN ('tema', 'item')),
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      mime TEXT NOT NULL DEFAULT 'application/octet-stream',
      content_b64 TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )
  `)
  database.run(`
    CREATE INDEX IF NOT EXISTS idx_entity_documents_owner
      ON entity_documents(owner_kind, owner_id)
  `)
  database.run(`
    CREATE TABLE IF NOT EXISTS loose_documents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mime TEXT NOT NULL DEFAULT 'application/octet-stream',
      content_b64 TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )
  `)
  // NULL = no choice of its own yet: see documentsOn and linksOn in queries.ts.
  for (const table of ['temi', 'items']) {
    for (const column of ['documents_on', 'urls_on', 'paths_on']) {
      if (!tableHasColumn(database, table, column)) {
        database.run(`ALTER TABLE ${table} ADD COLUMN ${column} INTEGER`)
      }
    }
  }
}

/** Item ↔ item relations (related / depends_on); additive on existing vaults. */
function ensureItemRelations(database: Database): void {
  try {
    database.run(`
      CREATE TABLE IF NOT EXISTS item_relations (
        id TEXT PRIMARY KEY,
        item_a_id TEXT NOT NULL,
        item_b_id TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('related', 'depends_on')),
        created_at TEXT NOT NULL,
        CHECK (item_a_id <> item_b_id),
        UNIQUE (item_a_id, item_b_id)
      )
    `)
    database.run(
      `CREATE INDEX IF NOT EXISTS idx_item_relations_a ON item_relations(item_a_id)`,
    )
    database.run(
      `CREATE INDEX IF NOT EXISTS idx_item_relations_b ON item_relations(item_b_id)`,
    )
  } catch {
    /* ignore */
  }
}

function ensureEntityLinkTitleColumn(database: Database): void {
  try {
    if (!tableHasColumn(database, 'entity_links', 'title')) {
      database.run(
        `ALTER TABLE entity_links ADD COLUMN title TEXT NOT NULL DEFAULT ''`,
      )
    }
  } catch {
    /* ignore */
  }
}

/** Date-only start/end/due → local datetime with T00:00:00. */
function migrateCalendarFieldsToDateTime(database: Database): void {
  const FLAG = 'calendar_datetime_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return
    const specs: Array<{ table: string; cols: string[] }> = [
      { table: 'projects', cols: ['start_date', 'end_date'] },
      { table: 'temi', cols: ['start_date', 'end_date', 'due_at'] },
      { table: 'items', cols: ['start_date', 'end_date', 'due_at'] },
    ]
    for (const { table, cols } of specs) {
      for (const col of cols) {
        if (!tableHasColumn(database, table, col)) continue
        database.run(
          `UPDATE ${table} SET ${col} = ${col} || 'T00:00:00'
           WHERE ${col} IS NOT NULL AND TRIM(${col}) != ''
             AND ${col} GLOB '????-??-??'`,
        )
      }
    }
    schemaFlagSet(database, FLAG, '1')
  } catch {
    /* ignore */
  }
}

/** One-shot: copy projects.gitlab_url into entity_links as the first URL. */
function migrateGitlabUrlToEntityLinks(database: Database): void {
  const FLAG = 'gitlab_url_to_entity_links_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return
    if (!tableHasColumn(database, 'projects', 'gitlab_url')) {
      schemaFlagSet(database, FLAG, '1')
      return
    }

    const stmt = database.prepare(
      `SELECT id, gitlab_url, created_at FROM projects
       WHERE gitlab_url IS NOT NULL AND TRIM(gitlab_url) != ''`,
    )
    const rows: Array<{ id: string; gitlab_url: string; created_at: string }> =
      []
    while (stmt.step()) {
      const r = stmt.getAsObject() as {
        id: string
        gitlab_url: string
        created_at: string
      }
      rows.push({
        id: String(r.id),
        gitlab_url: String(r.gitlab_url),
        created_at: String(r.created_at || new Date().toISOString().slice(0, 19)),
      })
    }
    stmt.free()

    for (const row of rows) {
      const exists = database.prepare(
        `SELECT 1 AS x FROM entity_links
         WHERE owner_kind = 'project' AND owner_id = :id AND link_kind = 'url'
         LIMIT 1`,
      )
      exists.bind({ ':id': row.id })
      const has = exists.step()
      exists.free()
      if (has) continue
      const id = `lnk-mig-${row.id}`
      database.run(
        `INSERT INTO entity_links
          (id, owner_kind, owner_id, link_kind, value, title, sort_order, created_at)
         VALUES (:id, 'project', :oid, 'url', :value, '', 0, :created_at)`,
        {
          ':id': id,
          ':oid': row.id,
          ':value': row.gitlab_url.trim(),
          ':created_at': row.created_at,
        },
      )
    }
    schemaFlagSet(database, FLAG, '1')
  } catch {
    /* ignore */
  }
}

/**
 * Manual Hot project order (Pickup + sidebar). One-shot: seed from name A–Z
 * so existing Hot projects get distinct orders before the user reorders.
 */
function ensureProjectHotSortOrder(database: Database): void {
  const FLAG = 'project_hot_sort_order_v1'
  try {
    if (!tableHasColumn(database, 'projects', 'hot_sort_order')) {
      database.run(
        'ALTER TABLE projects ADD COLUMN hot_sort_order INTEGER NOT NULL DEFAULT 0',
      )
    }
    if (schemaFlagGet(database, FLAG) === '1') return
    const rows = database.exec(
      `SELECT id FROM projects WHERE hot != 0 AND archived = 0
       ORDER BY name COLLATE NOCASE ASC, id ASC`,
    )
    if (rows.length > 0 && rows[0].values.length > 0) {
      let order = 0
      for (const value of rows[0].values) {
        const id = String(value[0])
        database.run(
          `UPDATE projects SET hot_sort_order = :o WHERE id = :id`,
          { ':o': order, ':id': id },
        )
        order += 1
      }
    }
    schemaFlagSet(database, FLAG, '1')
  } catch {
    /* ignore — schema already migrated */
  }
}

function ensureSchemaFlagsTable(database: Database): void {
  database.run(
    `CREATE TABLE IF NOT EXISTS schema_flags (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`,
  )
}

function schemaFlagGet(database: Database, key: string): string | null {
  try {
    const rows = database.exec(
      `SELECT value FROM schema_flags WHERE key = '${key.replace(/'/g, "''")}' LIMIT 1`,
    )
    if (rows.length > 0 && rows[0].values.length > 0) {
      return String(rows[0].values[0][0])
    }
  } catch {
    /* missing table */
  }
  return null
}

function schemaFlagSet(database: Database, key: string, value: string): void {
  ensureSchemaFlagsTable(database)
  database.run(
    `INSERT OR REPLACE INTO schema_flags (key, value) VALUES (:k, :v)`,
    { ':k': key, ':v': value },
  )
}

/**
 * Replace projects.crm with project_type + config_json; seed type defs +
 * builtin templates. Idempotent via schema_flags + CREATE IF NOT EXISTS.
 */
function migrateProjectTypesAndTemplates(database: Database): void {
  const FLAG = 'project_types_templates_v1'
  try {
    ensureSchemaFlagsTable(database)

    database.run(`
      CREATE TABLE IF NOT EXISTS project_type_defs (
        id TEXT PRIMARY KEY,
        label_en TEXT NOT NULL,
        label_it TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        builtin INTEGER NOT NULL DEFAULT 0
      )
    `)
    database.run(`
      CREATE TABLE IF NOT EXISTS project_templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        project_type TEXT NOT NULL,
        builtin INTEGER NOT NULL DEFAULT 0,
        config_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)

    if (!tableHasColumn(database, 'projects', 'project_type')) {
      database.run(
        `ALTER TABLE projects ADD COLUMN project_type TEXT NOT NULL DEFAULT 'software_dev'`,
      )
    }
    if (!tableHasColumn(database, 'projects', 'config_json')) {
      database.run(
        `ALTER TABLE projects ADD COLUMN config_json TEXT NOT NULL DEFAULT ''`,
      )
    }

    const now = new Date().toISOString().slice(0, 19)
    for (const t of DEFAULT_PROJECT_TYPES) {
      database.run(
        `INSERT OR IGNORE INTO project_type_defs
          (id, label_en, label_it, sort_order, builtin)
         VALUES (:id, :label_en, :label_it, :sort_order, 1)`,
        {
          ':id': t.id,
          ':label_en': t.label_en,
          ':label_it': t.label_it,
          ':sort_order': t.sort_order,
        },
      )
      const cfg = serializeProjectConfig(defaultConfigForType(t.id))
      database.run(
        `INSERT OR IGNORE INTO project_templates
          (id, name, project_type, builtin, config_json, created_at, updated_at)
         VALUES (:id, :name, :project_type, 1, :config_json, :created_at, :updated_at)`,
        {
          ':id': `tpl-builtin-${t.id}`,
          ':name': t.label_en,
          ':project_type': t.id,
          ':config_json': cfg,
          ':created_at': now,
          ':updated_at': now,
        },
      )
    }

    if (schemaFlagGet(database, FLAG) === '1') return

    const hasCrm = tableHasColumn(database, 'projects', 'crm')
    const rows = database.exec(
      `SELECT id, name${hasCrm ? ', crm' : ''} , project_type, config_json FROM projects`,
    )
    if (rows.length > 0) {
      for (const value of rows[0].values) {
        const id = String(value[0] ?? '')
        if (!id) continue
        const name = String(value[1] ?? '')
        let crm = 1
        let typeIdx = 2
        let cfgIdx = 3
        if (hasCrm) {
          crm = Number(value[2] ?? 1)
          typeIdx = 3
          cfgIdx = 4
        }
        const existingType = String(value[typeIdx] ?? '').trim()
        const existingCfg = String(value[cfgIdx] ?? '').trim()
        if (existingType && existingCfg) continue

        let projectType = existingType || 'software_dev'
        if (!existingType) {
          if (crm === 0) {
            projectType = 'compliance'
          } else if (
            id === 'prj-crm' ||
            /crm|dynamics/i.test(name)
          ) {
            projectType = 'crm_delivery'
          } else {
            projectType = 'software_dev'
          }
        }
        const configJson =
          existingCfg ||
          serializeProjectConfig(defaultConfigForType(projectType))
        database.run(
          `UPDATE projects SET project_type = :t, config_json = :c WHERE id = :id`,
          { ':t': projectType, ':c': configJson, ':id': id },
        )
      }
    }

    schemaFlagSet(database, FLAG, '1')
  } catch {
    /* ignore — leave existing schema */
  }
}

/**
 * Allow custom stage / item_type / artifact ids from templates.
 * Fresh schemas already omit CHECKs; older dumps may still constrain values.
 */
function relaxTemplateDimensionChecks(database: Database): void {
  const FLAG = 'template_dims_free_text_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return

    database.run(`PRAGMA foreign_keys = OFF`)

    if (tableHasColumn(database, 'temi', 'stage')) {
      database.run(`
        CREATE TABLE temi__free_v1 (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          stage TEXT,
          tema_type TEXT,
          priority INTEGER NOT NULL DEFAULT 2,
          start_date TEXT,
          due_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT ''
        )
      `)
      const hasTemaType = tableHasColumn(database, 'temi', 'tema_type')
      const hasDueAt = tableHasColumn(database, 'temi', 'due_at')
      const hasPriority = tableHasColumn(database, 'temi', 'priority')
      const hasStartDate = tableHasColumn(database, 'temi', 'start_date')
      database.run(`
        INSERT INTO temi__free_v1 (
          id, project_id, title, notes, stage, tema_type, priority, start_date, due_at, created_at, updated_at
        )
        SELECT
          id, project_id, title, notes, stage,
          ${hasTemaType ? 'tema_type' : 'NULL'},
          ${hasPriority ? 'priority' : '2'},
          ${hasStartDate ? 'start_date' : 'NULL'},
          ${hasDueAt ? 'due_at' : 'NULL'},
          created_at, updated_at
        FROM temi
      `)
      database.run(`DROP TABLE temi`)
      database.run(`ALTER TABLE temi__free_v1 RENAME TO temi`)
      database.run(`CREATE INDEX IF NOT EXISTS idx_temi_project ON temi(project_id)`)
      database.run(`CREATE INDEX IF NOT EXISTS idx_temi_stage ON temi(stage)`)
      database.run(`CREATE INDEX IF NOT EXISTS idx_temi_due ON temi(due_at)`)
    }

    if (tableHasColumn(database, 'items', 'item_type')) {
      database.run(`
        CREATE TABLE items__free_v1 (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          tema_id TEXT REFERENCES temi(id) ON DELETE SET NULL,
          title TEXT NOT NULL,
          body TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL CHECK (status IN ('todo', 'done', 'suspended')),
          item_type TEXT,
          crm_artifact TEXT,
          priority INTEGER NOT NULL DEFAULT 2,
          source_item_id TEXT,
          start_at TEXT,
          end_at TEXT,
          due_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `)
      database.run(`
        INSERT INTO items__free_v1 (
          id, project_id, tema_id, title, body, status,
          item_type, crm_artifact, priority, source_item_id,
          start_at, end_at, due_at, created_at, updated_at
        )
        SELECT
          id, project_id, tema_id, title, body, status,
          item_type, crm_artifact, priority, source_item_id,
          start_at, end_at, due_at, created_at, updated_at
        FROM items
      `)
      database.run(`DROP TABLE items`)
      database.run(`ALTER TABLE items__free_v1 RENAME TO items`)
      database.run(`CREATE INDEX IF NOT EXISTS idx_items_project ON items(project_id)`)
      database.run(`CREATE INDEX IF NOT EXISTS idx_items_tema ON items(tema_id)`)
      database.run(`CREATE INDEX IF NOT EXISTS idx_items_status ON items(status)`)
    }

    database.run(`PRAGMA foreign_keys = ON`)
    schemaFlagSet(database, FLAG, '1')
  } catch {
    try {
      database.run(`PRAGMA foreign_keys = ON`)
    } catch {
      /* ignore */
    }
  }
}

/**
 * Replace binary top_priority with levels 1|2|3 (1 = top, 2 = default, 3 = lowest).
 * Legacy: top_priority true → 1; false → 2.
 * Interim PR scale 0/1/2 (low/medium/high): one-shot remap 0→3, 1→2, 2→1.
 */
function migrateItemPriorityColumn(database: Database): void {
  const FLAG = 'item_priority_123'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return

    const hasLegacy = tableHasColumn(database, 'items', 'top_priority')
    const hasPriority = tableHasColumn(database, 'items', 'priority')

    if (hasLegacy && !hasPriority) {
      database.run(
        `UPDATE items SET top_priority = CASE WHEN top_priority != 0 THEN 1 ELSE 2 END`,
      )
      database.run(`ALTER TABLE items RENAME COLUMN top_priority TO priority`)
      schemaFlagSet(database, FLAG, '1')
      return
    }
    if (!hasPriority) {
      database.run(
        `ALTER TABLE items ADD COLUMN priority INTEGER NOT NULL DEFAULT 2`,
      )
      schemaFlagSet(database, FLAG, '1')
      return
    }

    // Interim low/medium/high (0/1/2) → 3/2/1 when the column still defaults to 0
    // (or any row is still 0). Fresh schema default 2 means already on 1|2|3.
    let dflt: string | null = null
    try {
      const info = database.exec(`PRAGMA table_info(items)`)
      if (info.length > 0) {
        for (const row of info[0].values) {
          if (String(row[1]) === 'priority') {
            dflt = row[4] == null ? null : String(row[4])
            break
          }
        }
      }
    } catch {
      /* ignore */
    }
    const hasZero = database.exec(
      `SELECT 1 AS x FROM items WHERE priority = 0 LIMIT 1`,
    )
    const needsRemap =
      dflt === '0' ||
      (hasZero.length > 0 && hasZero[0].values.length > 0)
    if (needsRemap) {
      database.run(
        `UPDATE items SET priority = CASE priority
           WHEN 0 THEN 3
           WHEN 1 THEN 2
           WHEN 2 THEN 1
           ELSE priority END`,
      )
    }
    schemaFlagSet(database, FLAG, '1')
  } catch {
    /* ignore — schema already migrated */
  }
}

/** Classify notes as daily vs knowledge (knowledge = flag within Notes). */
/** Items flagged as components to promote Dev → UAT → Production (Pipeline). */
function ensureItemToReleaseColumn(database: Database): void {
  // A fresh vault runs the legacy items rebuild above, which drops `stage`.
  if (!tableHasColumn(database, 'items', 'stage')) {
    database.run('ALTER TABLE items ADD COLUMN stage TEXT')
  }
  if (tableHasColumn(database, 'items', 'to_release')) return
  database.run(
    'ALTER TABLE items ADD COLUMN to_release INTEGER NOT NULL DEFAULT 0',
  )
}

function ensureNoteKindColumn(database: Database): void {
  if (!tableHasColumn(database, 'notes', 'kind')) {
    database.run(
      `ALTER TABLE notes ADD COLUMN kind TEXT NOT NULL DEFAULT 'knowledge'`,
    )
  }
  try {
    database.run(
      `UPDATE notes SET kind = 'daily'
       WHERE title GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9] Daily Note'
          OR title GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9] Quick Note'`,
    )
  } catch {
    /* ignore */
  }
}

/**
 * Allow `kind = 'question'` on notes (XOR with knowledge).
 * Fresh schemas already include it; older DBs may still have
 * CHECK (kind IN ('daily', 'knowledge')) — rebuild once.
 */
function expandNoteKindAllowQuestion(database: Database): void {
  const FLAG = 'notes_kind_question_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return
    if (!tableHasColumn(database, 'notes', 'kind')) {
      schemaFlagSet(database, FLAG, '1')
      return
    }

    database.run(`PRAGMA foreign_keys = OFF`)
    database.run(`
      CREATE TABLE notes__kind_v2 (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        project_id TEXT,
        kind TEXT NOT NULL DEFAULT 'knowledge'
          CHECK (kind IN ('daily', 'knowledge', 'question')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    database.run(`
      INSERT INTO notes__kind_v2 (
        id, title, body, project_id, kind, created_at, updated_at
      )
      SELECT
        id, title, body, project_id, kind, created_at, updated_at
      FROM notes
    `)
    database.run(`DROP TABLE notes`)
    database.run(`ALTER TABLE notes__kind_v2 RENAME TO notes`)
    database.run(
      `CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes(updated_at)`,
    )
    database.run(`PRAGMA foreign_keys = ON`)
    schemaFlagSet(database, FLAG, '1')
  } catch {
    try {
      database.run(`PRAGMA foreign_keys = ON`)
    } catch {
      /* ignore */
    }
    /* ignore — already migrated or incompatible dump */
  }
}

/**
 * Allow `kind = 'quick'` on notes (Quick Notes ≠ calendar Daily Notes).
 * Also reclassify non-calendar rows wrongly stored as `daily`.
 * Fresh schemas already include it; older DBs rebuild CHECK once.
 */
function expandNoteKindAllowQuick(database: Database): void {
  const FLAG = 'notes_kind_quick_v1'
  try {
    ensureSchemaFlagsTable(database)
    if (schemaFlagGet(database, FLAG) === '1') return
    if (!tableHasColumn(database, 'notes', 'kind')) {
      schemaFlagSet(database, FLAG, '1')
      return
    }

    database.run(`PRAGMA foreign_keys = OFF`)
    database.run(`
      CREATE TABLE notes__kind_v3 (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        project_id TEXT,
        kind TEXT NOT NULL DEFAULT 'knowledge'
          CHECK (kind IN ('daily', 'quick', 'knowledge', 'question')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    database.run(`
      INSERT INTO notes__kind_v3 (
        id, title, body, project_id, kind, created_at, updated_at
      )
      SELECT
        id,
        title,
        body,
        project_id,
        CASE
          WHEN kind = 'daily'
            AND title NOT GLOB
              '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9] Daily Note'
            AND title NOT GLOB
              '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9] Quick Note'
          THEN 'quick'
          ELSE kind
        END,
        created_at,
        updated_at
      FROM notes
    `)
    database.run(`DROP TABLE notes`)
    database.run(`ALTER TABLE notes__kind_v3 RENAME TO notes`)
    database.run(
      `CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes(updated_at)`,
    )
    database.run(`PRAGMA foreign_keys = ON`)
    schemaFlagSet(database, FLAG, '1')
  } catch {
    try {
      database.run(`PRAGMA foreign_keys = ON`)
    } catch {
      /* ignore */
    }
    /* ignore — already migrated or incompatible dump */
  }
}

/** Move legacy item.stage onto temi (most advanced among the tema’s items). */
function migrateTemaStagesFromItems(database: Database): void {
  const rank = (s: string | null): number => {
    if (s === 'think') return 1
    if (s === 'sviluppo') return 2
    if (s === 'collaudo') return 3
    if (s === 'produzione') return 4
    return 0
  }
  try {
    if (!tableHasColumn(database, 'temi', 'stage')) return
    // Only copy from items when the legacy column still exists.
    if (!tableHasColumn(database, 'items', 'stage')) return

    const temiStmt = database.prepare(
      `SELECT id FROM temi WHERE stage IS NULL OR stage = ''`,
    )
    const temi: Array<{ id: string }> = []
    while (temiStmt.step()) {
      const r = temiStmt.getAsObject() as { id: string }
      temi.push({ id: String(r.id) })
    }
    temiStmt.free()

    for (const tema of temi) {
      const itemStmt = database.prepare(
        `SELECT stage, status FROM items
         WHERE tema_id = :id AND stage IS NOT NULL AND stage != ''`,
      )
      itemStmt.bind({ ':id': tema.id })
      let best: string | null = null
      let bestRank = 0
      while (itemStmt.step()) {
        const r = itemStmt.getAsObject() as { stage: string; status: string }
        const stage = String(r.stage)
        const rnk = rank(stage)
        const score = rnk + (String(r.status) === 'done' ? 0.1 : 0)
        if (score > bestRank) {
          bestRank = score
          best = stage
        }
      }
      itemStmt.free()
      if (!best) continue
      database.run(`UPDATE temi SET stage = :stage WHERE id = :id`, {
        ':id': tema.id,
        ':stage': best,
      })
    }
  } catch {
    /* ignore — legacy dumps without items.stage */
  }
}

/** Seed / repair distinct colors so migrated dumps aren’t all the default blue. */
function ensureDistinctAccountColors(database: Database): void {
  const seedColors: Record<string, string> = {
    'acc-nord': '#4f8f6e',
    'acc-blu': '#3d6ea8',
    'acc-agri': '#c46a3a',
    'acc-int': '#5c6b7a',
  }
  for (const [id, color] of Object.entries(seedColors)) {
    try {
      database.run(`UPDATE accounts SET color = :color WHERE id = :id`, {
        ':id': id,
        ':color': color,
      })
    } catch {
      /* ignore */
    }
  }

  const palette = [
    '#c9a227',
    '#4f8f6e',
    '#3d6ea8',
    '#8b5a9e',
    '#c46a3a',
    '#2a9d8f',
    '#b03a5b',
    '#5c6b7a',
  ]
  const defaultColor = '#3d6ea8'
  try {
    const stmt = database.prepare(
      `SELECT id, color FROM accounts ORDER BY name COLLATE NOCASE`,
    )
    const rows: Array<{ id: string; color: string }> = []
    while (stmt.step()) {
      const r = stmt.getAsObject() as { id: string; color: string }
      rows.push({ id: String(r.id), color: String(r.color || defaultColor) })
    }
    stmt.free()

    const seedIds = new Set(Object.keys(seedColors))
    const needs = rows.filter(
      (r) => !seedIds.has(r.id) && (r.color === defaultColor || !r.color),
    )
    // Only redistribute when several non-seed accounts share the migration default.
    if (needs.length <= 1) return

    const used = new Set(
      rows
        .filter((r) => seedIds.has(r.id) || r.color !== defaultColor)
        .map((r) => r.color),
    )
    let pi = 0
    for (const acc of needs) {
      while (pi < palette.length * 2 && used.has(palette[pi % palette.length])) {
        pi += 1
      }
      const color = palette[pi % palette.length]
      pi += 1
      used.add(color)
      database.run(`UPDATE accounts SET color = :color WHERE id = :id`, {
        ':id': acc.id,
        ':color': color,
      })
    }
  } catch {
    /* ignore */
  }
}

async function loadVaultDump(
  workspaceId: string,
): Promise<{ saved: string | null }> {
  let saved: string | null = null
  if (isDesktopApp()) {
    saved = await loadDesktopDbDump(workspaceId)
  }
  if (!saved) {
    saved = localStorage.getItem(vaultStorageKey(workspaceId))
  }
  // Legacy single-vault key — only for the default workspace.
  if (!saved && workspaceId === DEFAULT_WORKSPACE_ID) {
    saved = localStorage.getItem(LEGACY_STORAGE_KEY)
  }
  return { saved }
}

function ensureCryptoMetaFromDump(
  workspaceId: string,
  saved: string,
): VaultCryptoMeta | null {
  const existing = loadVaultCryptoMeta(workspaceId)
  if (existing) return existing
  try {
    const meta = metaFromEncryptedBlob(parseEncryptedVaultBlob(saved))
    saveVaultCryptoMeta(workspaceId, meta)
    return meta
  } catch {
    return null
  }
}

async function resolveDumpToPlaintext(
  workspaceId: string,
  saved: string,
): Promise<{ plain: string | null; locked: boolean }> {
  if (!looksLikeEncryptedVault(saved)) {
    return { plain: saved, locked: false }
  }

  ensureCryptoMetaFromDump(workspaceId, saved)

  const session = getSessionKey(workspaceId)
  if (session) {
    try {
      const plain = await decryptEncryptedDump(saved, session)
      return { plain, locked: false }
    } catch {
      clearSessionKey(workspaceId)
    }
  }

  pendingLockedDump = { workspaceId, ciphertext: saved }
  return { plain: null, locked: true }
}

/** The open vault is new and was never saved (see `startFirstVault`). */
let firstLaunch = false

export async function openDatabase(
  options: OpenDatabaseOptions = {},
): Promise<OpenDatabaseResult> {
  loadWorkspaceRegistry()
  const workspaceId = options.workspaceId ?? getActiveWorkspaceId()
  if (db && activeVaultId === workspaceId) {
    return { firstLaunch, workspaceId }
  }
  if (db) {
    closeDatabaseInMemory()
  }

  SQL = await initSqlJs({ locateFile: () => wasmUrl })
  pendingLockedDump = null

  // Desktop: prefer AppData file (survives updates). Browser: localStorage.
  // These are separate stores — Vite browser data does NOT auto-move into Tauri.
  const { saved } = await loadVaultDump(workspaceId)
  const welcomeIfEmpty =
    options.welcomeIfEmpty ?? workspaceId === DEFAULT_WORKSPACE_ID

  firstLaunch = false

  if (saved) {
    const { plain, locked } = await resolveDumpToPlaintext(workspaceId, saved)
    if (locked || plain == null) {
      activeVaultId = workspaceId
      return { firstLaunch, workspaceId, locked: true }
    }
    db = openDump(SQL, plain)
    activeVaultId = workspaceId
    // Migrate browser/WebView dump into AppData on first desktop launch.
    if (isDesktopApp()) {
      persistDatabase()
    } else if (
      workspaceId === DEFAULT_WORKSPACE_ID &&
      !localStorage.getItem(vaultStorageKey(workspaceId))
    ) {
      // One-time copy from legacy key into workspace-scoped key.
      persistDatabase()
    }
  } else {
    // One-time migrate from v4 dump if present (default workspace only).
    const legacy =
      workspaceId === DEFAULT_WORKSPACE_ID
        ? localStorage.getItem('twice.sqlite.v4')
        : null
    if (legacy) {
      db = openDump(SQL, legacy)
      activeVaultId = workspaceId
      persistDatabase()
    } else {
      db = new SQL.Database()
      activeVaultId = workspaceId
      applySchemaAndMigrate(db)
      if (welcomeIfEmpty) firstLaunch = true
      else persistDatabase()
    }
  }

  return { firstLaunch, workspaceId }
}

/** First launch: save the new vault, empty or with the fictional sample data. */
export function startFirstVault(withSampleData: boolean): void {
  if (!firstLaunch) return
  if (withSampleData) seedDatabase(getDatabase())
  persistDatabase()
}

/** Close the in-memory DB without wiping persisted vault files. */
function closeDatabaseInMemory(): void {
  if (db) {
    try {
      db.close()
    } catch {
      /* ignore */
    }
  }
  db = null
  activeVaultId = null
}

/**
 * Persist current vault, then open another workspace vault.
 * New workspaces use an empty schema (no demo seed).
 * Throws, keeping the current vault open, when the current vault cannot be
 * saved (its changes only exist in memory) or the other one cannot be opened.
 */
export async function switchDatabaseWorkspace(
  workspaceId: string,
  options: { welcomeIfEmpty?: boolean } = {},
): Promise<OpenDatabaseResult> {
  if (db) {
    persistDatabase()
    // Wait for any in-flight write before swapping files.
    await persistChain
    if (persistError) {
      throw new Error(tr('The open vault is not saved yet: {0}', persistError))
    }
  }
  const previous = { db, activeVaultId }
  db = null
  activeVaultId = null
  try {
    const result = await openDatabase({
      workspaceId,
      welcomeIfEmpty: options.welcomeIfEmpty ?? false,
    })
    previous.db?.close()
    return result
  } catch (err) {
    db = previous.db
    activeVaultId = previous.activeVaultId
    throw err
  }
}

/**
 * Remove local vault storage for a workspace (browser + desktop).
 * Also clears encryption meta + session key (no recovery without password).
 * Caller must not leave this vault open — switch away first if active.
 */
export async function wipeWorkspaceVault(workspaceId: string): Promise<void> {
  if (activeVaultId === workspaceId) {
    throw new Error(tr('Cannot wipe the open workspace vault; switch away first'))
  }
  await persistChain
  wipeBrowserVaultStorage(workspaceId)
  clearSessionKey(workspaceId)
  clearVaultCryptoMeta(workspaceId)
  if (isDesktopApp()) {
    await deleteDesktopVault(workspaceId)
  }
}

/** True when the workspace vault has at-rest encryption enabled. */
export function isWorkspaceEncrypted(workspaceId: string): boolean {
  return isVaultEncryptionEnabled(workspaceId)
}

/**
 * Verify encryption password for a workspace (delete gate).
 * Returns false on wrong password; throws if the vault is not encrypted.
 */
export async function verifyWorkspacePassword(
  workspaceId: string,
  password: string,
): Promise<boolean> {
  const meta = loadVaultCryptoMeta(workspaceId)
  if (!meta) throw new Error(tr('Vault is not encrypted'))
  const key = await unlockWithPassword(password, meta)
  return key != null
}

/**
 * One row of a vault that is not the open one, read from a throwaway copy in
 * memory. Nothing is migrated or written back.
 */
export async function readVaultRow(
  workspaceId: string,
  sql: string,
  password?: string,
): Promise<Record<string, SqlValue> | null> {
  const { saved } = await loadVaultDump(workspaceId)
  if (!saved) throw new Error(tr('That vault has not been saved yet'))
  let plain = saved
  if (looksLikeEncryptedVault(saved)) {
    let key = getSessionKey(workspaceId)
    if (!key) {
      if (!password) throw new Error(tr('Password required'))
      const meta = metaFromEncryptedBlob(parseEncryptedVaultBlob(saved))
      key = await unlockWithPassword(password, meta)
      if (!key) throw new Error(tr('Wrong password'))
    }
    plain = await decryptEncryptedDump(saved, key)
  }
  SQL ??= await initSqlJs({ locateFile: () => wasmUrl })
  const database = openDump(SQL, plain)
  try {
    const statement = database.prepare(sql)
    const row = statement.step() ? statement.getAsObject() : null
    statement.free()
    return row
  } finally {
    database.close()
  }
}

/** SCHEMA_SQL is additive; never let a mid-script failure skip column migrations. */
function applySchemaAndMigrate(database: Database): void {
  try {
    database.run(SCHEMA_SQL)
  } catch {
    // Older dumps can trip on indexes/constraints that reference columns
    // added only in migrateSchema — continue and repair below.
  }
  migrateSchema(database)
  // Every column is there now: add the tables an interrupted run left out.
  database.run(SCHEMA_SQL)
}

export function getDatabase(): Database {
  if (!db) throw new Error(tr('Database not initialized'))
  return db
}

async function writeVaultDump(
  workspaceId: string,
  payload: string,
): Promise<void> {
  try {
    localStorage.setItem(vaultStorageKey(workspaceId), payload)
  } catch (err) {
    console.error('TWICE: localStorage persist failed', err)
    // On desktop this is only a second copy; in the browser it is the vault.
    if (!isDesktopApp()) throw err
  }
  if (isDesktopApp()) {
    await saveDesktopDbDump(payload, workspaceId)
  }
}

/** Queue one write and record whether it reached the disk. */
function queuePersist(
  workspaceId: string,
  buildPayload: () => string | Promise<string>,
): void {
  persistChain = persistChain
    .then(async () => writeVaultDump(workspaceId, await buildPayload()))
    .then(() => {
      setPersistError(null)
      for (const listener of vaultSavedListeners) listener(workspaceId)
    })
    .catch((err) => {
      console.error('TWICE: vault persist failed', err)
      setPersistError(errorDetail(err))
    })
}

/** Save the open vault. A failure is reported through `getPersistError`. */
export function persistDatabase(): void {
  if (!db) return
  firstLaunch = false
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  const plain = exportDatabaseBase64()
  const key = getSessionKey(workspaceId)
  const meta = loadVaultCryptoMeta(workspaceId)

  queuePersist(workspaceId, () =>
    key && meta ? encryptPlainDump(plain, key, meta) : plain,
  )
}

/** Wait for queued encrypt + disk writes (enable/disable / switch). */
export async function flushPersist(): Promise<void> {
  await persistChain
}

/** Raw sql.js dump as base64 — plaintext bytes of the open DB. */
export function exportDatabaseBase64(): string {
  if (!db) throw new Error(tr('Database not initialized'))
  return uint8ToBase64(db.export())
}

/**
 * Export for USB / Import. When encryption is on, returns the ciphertext
 * blob (+ header) so the file stays protected at rest.
 */
export async function exportVaultFileContent(): Promise<{
  filename: string
  content: string
}> {
  if (!db) throw new Error(tr('Database not initialized'))
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  const stamp = new Date().toISOString().slice(0, 10)
  const plain = exportDatabaseBase64()
  const key = getSessionKey(workspaceId)
  const meta = loadVaultCryptoMeta(workspaceId)
  if (key && meta) {
    const content = await encryptPlainDump(plain, key, meta)
    return {
      filename: `${getStorageKey()}-${stamp}.twiceenc.json`,
      content,
    }
  }
  return {
    filename: `${getStorageKey()}-${stamp}.b64`,
    content: plain,
  }
}

export function isActiveVaultEncrypted(): boolean {
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  return isVaultEncryptionEnabled(workspaceId)
}

/** Unlock a locked vault with the password (launch / workspace switch). */
export async function unlockVaultWithPassword(
  password: string,
): Promise<OpenDatabaseResult> {
  const pending = pendingLockedDump
  if (!pending) throw new Error(tr('No locked vault to unlock'))
  // The file says which password opens it: the stored copy can be ahead of it
  // if the app stopped in the middle of a password change.
  const meta = metaFromEncryptedBlob(
    parseEncryptedVaultBlob(pending.ciphertext),
  )
  const key = await unlockWithPassword(password, meta)
  if (!key) throw new Error(tr('Wrong password'))
  saveVaultCryptoMeta(pending.workspaceId, meta)
  setSessionKey(pending.workspaceId, key)
  const plain = await decryptEncryptedDump(pending.ciphertext, key)

  if (!SQL) SQL = await initSqlJs({ locateFile: () => wasmUrl })
  const opened = openDump(SQL, plain)
  pendingLockedDump = null
  if (db) {
    try {
      db.close()
    } catch {
      /* ignore */
    }
  }
  activeVaultId = pending.workspaceId
  db = opened
  return {
    firstLaunch: false,
    workspaceId: pending.workspaceId,
    locked: false,
  }
}

/** Turn on at-rest encryption for the open vault (password never stored). */
export async function enableVaultEncryption(password: string): Promise<void> {
  if (!db) throw new Error(tr('Database not initialized'))
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  if (isVaultEncryptionEnabled(workspaceId)) {
    throw new Error(tr('Vault is already encrypted'))
  }
  const { meta, key } = await createCryptoFromPassword(password)
  saveVaultCryptoMeta(workspaceId, meta)
  setSessionKey(workspaceId, key)
  persistDatabase()
  await flushPersist()
}

/** Re-encrypt the open vault with a new password, never writing it in clear. */
export async function changeVaultPassword(
  current: string,
  next: string,
): Promise<void> {
  if (!db) throw new Error(tr('Database not initialized'))
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  const meta = loadVaultCryptoMeta(workspaceId)
  if (!meta) throw new Error(tr('Vault is not encrypted'))
  const oldKey = await unlockWithPassword(current, meta)
  if (!oldKey) throw new Error(tr('Wrong password'))
  const created = await createCryptoFromPassword(next)
  saveVaultCryptoMeta(workspaceId, created.meta)
  setSessionKey(workspaceId, created.key)
  persistDatabase()
  await flushPersist()
  if (persistError) {
    const reason = persistError
    saveVaultCryptoMeta(workspaceId, meta)
    setSessionKey(workspaceId, oldKey)
    persistDatabase()
    await flushPersist()
    throw new Error(tr('Password not changed: {0}', reason))
  }
}

/** Turn off encryption: verify password, then rewrite dump as plaintext. */
export async function disableVaultEncryption(password: string): Promise<void> {
  if (!db) throw new Error(tr('Database not initialized'))
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  const meta = loadVaultCryptoMeta(workspaceId)
  if (!meta) throw new Error(tr('Vault is not encrypted'))
  const key = await unlockWithPassword(password, meta)
  if (!key) throw new Error(tr('Wrong password'))
  clearSessionKey(workspaceId)
  clearVaultCryptoMeta(workspaceId)
  const plain = exportDatabaseBase64()
  queuePersist(workspaceId, () => plain)
  await flushPersist()
}

/**
 * Replace vault from Import text. Encrypted blobs require a password.
 * After a successful encrypted import, the workspace stays encrypted.
 */
export async function loadDatabaseFromImportText(
  text: string,
  password?: string,
): Promise<{ encrypted: boolean }> {
  if (!SQL) throw new Error(tr('sql.js not loaded'))
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  const trimmed = text.trim()

  if (looksLikeEncryptedVault(trimmed)) {
    if (!password) throw new Error(tr('Password required for encrypted vault'))
    const { plaintextB64, meta, key } = await decryptBlobWithPassword(
      trimmed,
      password,
    )
    const opened = openDump(SQL, plaintextB64)
    if (db) db.close()
    db = opened
    saveVaultCryptoMeta(workspaceId, meta)
    setSessionKey(workspaceId, key)
    persistDatabase()
    await flushPersist()
    return { encrypted: true }
  }

  loadDatabaseFromBase64(trimmed)
  // If this workspace was encrypted, keep encrypting new plaintext import.
  if (isVaultEncryptionEnabled(workspaceId) && getSessionKey(workspaceId)) {
    persistDatabase()
    await flushPersist()
  }
  return { encrypted: false }
}

/**
 * Replace the in-browser DB from a local-only base64 dump
 * (e.g. `/tmp/twice-local-seed.b64` from `scripts/seed-local-from-zip.mjs`).
 * Never commit those dumps.
 */
export function loadDatabaseFromBase64(b64: string): Database {
  if (!SQL) throw new Error(tr('sql.js not loaded'))
  const opened = openDump(SQL, b64)
  if (db) db.close()
  db = opened
  persistDatabase()
  return db
}
