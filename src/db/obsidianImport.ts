import { v4 as uuid } from 'uuid'
import {
  asBool,
  asString,
  parseFrontmatter,
  tagList,
  wikiTarget,
} from '../lib/frontmatter'
import { scrubSecrets } from '../lib/scrubSecrets'
import { intToPriority, priorityToInt } from '../lib/itemPriority'
import type { ItemPriority, ItemStatus, TemaStage } from './types'
import { getDatabase, persistDatabase } from './client'

export type ImportFile = { path: string; content: string }

export type ImportReport = {
  accounts: number
  projects: number
  temi: number
  items: number
  skipped: number
  warnings: string[]
}

function nowIso(): string {
  return new Date().toISOString().slice(0, 19)
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, '/')
}

function stripExt(name: string): string {
  return name.replace(/\.md$/i, '')
}

function statusFromTags(tags: string[]): ItemStatus {
  if (tags.includes('done')) return 'done'
  if (tags.includes('suspended')) return 'suspended'
  if (
    tags.includes('in_progress') ||
    tags.includes('in-progress') ||
    tags.includes('doing')
  ) {
    return 'in_progress'
  }
  return 'todo'
}

function stageFromFm(data: Record<string, unknown>): TemaStage | null {
  const raw = asString(data.stage).toLowerCase()
  if (
    raw === 'think' ||
    raw === 'sviluppo' ||
    raw === 'collaudo' ||
    raw === 'produzione'
  ) {
    return raw
  }
  if (asBool(data.produzione)) return 'produzione'
  if (asBool(data.collaudo)) return 'collaudo'
  if (asBool(data.sviluppo)) return 'sviluppo'
  if (asBool(data.think)) return 'think'
  return null
}

function stageRank(s: TemaStage | null): number {
  if (s === 'think') return 1
  if (s === 'sviluppo') return 2
  if (s === 'collaudo') return 3
  if (s === 'produzione') return 4
  return 0
}

/** Prefer `priority: 1|2|3`; also high|medium|low and legacy top_priority. */
function priorityFromFm(data: Record<string, unknown>): ItemPriority {
  const raw = asString(data.priority).toLowerCase()
  if (raw === '1' || raw === '2' || raw === '3') {
    return intToPriority(Number(raw))
  }
  // Legacy labels from interim PR / markdown.
  if (raw === 'high') return 1
  if (raw === 'medium') return 2
  if (raw === 'low') return 3
  if (raw === '0') return 3
  if (asBool(data.top_priority)) return 1
  return 2
}

function findProjectsRoot(files: ImportFile[]): string | null {
  for (const f of files) {
    const p = normalizePath(f.path)
    const idx = p.toLowerCase().indexOf('/projects/')
    if (idx >= 0) return p.slice(0, idx + '/Projects'.length)
    if (/^projects\//i.test(p)) return 'Projects'
  }
  return null
}

function relUnder(root: string, path: string): string | null {
  const p = normalizePath(path)
  const r = normalizePath(root).replace(/\/$/, '')
  if (p === r || p.startsWith(r + '/')) {
    return p.slice(r.length).replace(/^\//, '')
  }
  // case-insensitive Projects
  const lower = p.toLowerCase()
  const marker = '/projects/'
  const idx = lower.indexOf(marker)
  if (idx >= 0) return p.slice(idx + marker.length)
  if (/^projects\//i.test(p)) return p.replace(/^projects\//i, '')
  return null
}

/**
 * Import an Obsidian vault folder (local FileList paths) into SQLite.
 * Only Account / Project MoC / Tema (K) / Item notes are mapped.
 */
export function importObsidianVault(files: ImportFile[], opts?: { replace?: boolean }): ImportReport {
  const db = getDatabase()
  const warnings: string[] = []
  const report: ImportReport = {
    accounts: 0,
    projects: 0,
    temi: 0,
    items: 0,
    skipped: 0,
    warnings,
  }

  const mdFiles = files.filter((f) => /\.md$/i.test(f.path))
  const root = findProjectsRoot(mdFiles)
  if (!root) {
    warnings.push('No Projects/ folder found in the selected files.')
    return report
  }

  if (opts?.replace) {
    db.run('DELETE FROM entity_documents')
    db.run('DELETE FROM items')
    db.run('DELETE FROM temi')
    db.run('DELETE FROM projects')
    db.run('DELETE FROM accounts')
  }

  const accountIdByName = new Map<string, string>()
  const projectIdByKey = new Map<string, string>() // folder or moc name
  const temaIdByKey = new Map<string, string>()

  const run = (sql: string, params: Record<string, unknown>) => {
    db.run(sql, params as never)
  }

  // Accounts from Projects/Account/*.md
  for (const f of mdFiles) {
    const rel = relUnder(root, f.path)
    if (!rel) continue
    const m = rel.match(/^Account\/([^/]+)\.md$/i)
    if (!m) continue
    const name = stripExt(m[1])
    if (name.startsWith('_')) {
      report.skipped += 1
      continue
    }
    const { data } = parseFrontmatter(f.content)
    const id = uuid()
    const active = data.active === false || data.status === 'inactive' ? 0 : 1
    const created = asString(data.since) || nowIso()
    try {
      run(
        `INSERT OR IGNORE INTO accounts (id, name, active, notes, created_at)
         VALUES (:id, :name, :active, :notes, :created_at)`,
        { ':id': id, ':name': name, ':active': active, ':notes': '', ':created_at': created },
      )
      const stmt = db.prepare('SELECT id FROM accounts WHERE name = :name')
      stmt.bind({ ':name': name })
      const existing = stmt.step() ? String(stmt.getAsObject().id) : id
      stmt.free()
      accountIdByName.set(name.toUpperCase(), existing)
      if (existing === id) report.accounts += 1
      else report.skipped += 1
    } catch (e) {
      warnings.push(`Account ${name}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  // Project folders: <Account> - <Project>/_*.md MoC
  for (const f of mdFiles) {
    const rel = relUnder(root, f.path)
    if (!rel) continue
    const parts = rel.split('/')
    if (parts.length < 2) continue
    const folder = parts[0]
    if (/^Account$/i.test(folder) || folder.startsWith('_') || /^_SAL$/i.test(folder)) continue
    const file = parts[parts.length - 1]
    if (!file.startsWith('_') || !file.endsWith('.md')) continue
    if (parts.length !== 2) continue // only MoC at project root

    const { data, body } = parseFrontmatter(f.content)
    const accountWiki = wikiTarget(data.account)
    const accountName = (accountWiki ?? folder.split(' - ')[0] ?? 'UNKNOWN').replace(/^_/, '')
    let accountId = accountIdByName.get(accountName.toUpperCase())
    if (!accountId) {
      accountId = uuid()
      run(
        `INSERT INTO accounts (id, name, active, notes, color, created_at)
         VALUES (:id, :name, 1, '', '#3d6ea8', :created_at)`,
        { ':id': accountId, ':name': accountName.toUpperCase(), ':created_at': nowIso() },
      )
      accountIdByName.set(accountName.toUpperCase(), accountId)
      report.accounts += 1
    }

    const projectName =
      folder.includes(' - ') ? folder.split(' - ').slice(1).join(' - ') : stripExt(file).replace(/^_/, '')
    const projectId = uuid()
    const start = asString(data.start).slice(0, 10) || null
    const end = asString(data.end).slice(0, 10) || null
    const repo = asString(data.repository) || null
    const summary = body
      .replace(/^#\s*Progetto\s*/i, '')
      .split(/\n#\s+/)[0]
      ?.trim() ?? ''

    run(
      `INSERT INTO projects (
         id, account_id, name, summary, start_date, end_date, gitlab_url,
         hot, hot_sort_order, online, archived, crm, project_type, config_json, created_at
       ) VALUES (
         :id, :account_id, :name, :summary, :start_date, :end_date, :gitlab_url,
         0, 0, 0, 0, 1, 'software_dev', '', :created_at
       )`,
      {
        ':id': projectId,
        ':account_id': accountId,
        ':name': projectName,
        ':summary': scrubSecrets(summary).slice(0, 4000),
        ':start_date': start,
        ':end_date': end,
        ':gitlab_url': repo && repo !== 'https:' ? repo : null,
        ':created_at': nowIso(),
      },
    )
    projectIdByKey.set(folder, projectId)
    projectIdByKey.set(stripExt(file), projectId)
    projectIdByKey.set(`_${projectName}`, projectId)
    projectIdByKey.set(projectName, projectId)
    report.projects += 1
  }

  // Temi: K *.md or _K *.md inside project subfolders
  for (const f of mdFiles) {
    const rel = relUnder(root, f.path)
    if (!rel) continue
    const parts = rel.split('/')
    if (parts.length < 3) continue
    const folder = parts[0]
    const file = parts[parts.length - 1]
    const isK = /^(_?K\s|K\s)/i.test(file) || /tags.*knowledge/i.test(f.content.slice(0, 200))
    if (!isK && !/^K /i.test(file) && !file.startsWith('_K')) continue
    // Prefer filename pattern
    if (!/(^|\/)(_?K\s)/i.test(file) && !/^K\s/i.test(file)) {
      const tags = tagList(parseFrontmatter(f.content).data)
      if (!tags.includes('knowledge') && !tags.some((t) => t.includes('knowledge'))) {
        continue
      }
    }

    const projectId = projectIdByKey.get(folder)
    if (!projectId) {
      report.skipped += 1
      continue
    }
    const { data, body } = parseFrontmatter(f.content)
    const title =
      stripExt(file)
        .replace(/^_?K\s+/i, '')
        .replace(/^\d{4}-\d{2}-\d{2}\s+\d{4}\s+/, '')
        .trim() || stripExt(file)
    const temaId = uuid()
    const createdRaw = asString(data.created_at) || nowIso()
    const created =
      createdRaw.length === 10 ? `${createdRaw}T00:00:00` : createdRaw
    const temaStage = stageFromFm(data)
    run(
      `INSERT INTO temi (id, project_id, title, notes, stage, due_at, created_at, updated_at)
       VALUES (:id, :project_id, :title, :notes, :stage, :due_at, :created_at, :updated_at)`,
      {
        ':id': temaId,
        ':project_id': projectId,
        ':title': title,
        ':notes': scrubSecrets(body.trim()).slice(0, 8000),
        ':stage': temaStage,
        ':due_at': null,
        ':created_at': created,
        ':updated_at': created,
      },
    )
    const clusterFolder = parts.length >= 3 ? parts.slice(0, -1).join('/') : folder
    temaIdByKey.set(clusterFolder, temaId)
    temaIdByKey.set(stripExt(file), temaId)
    temaIdByKey.set(`K ${title}`, temaId)
    report.temi += 1
  }

  // Items: dated markdown with todo/done/suspended tags
  for (const f of mdFiles) {
    const rel = relUnder(root, f.path)
    if (!rel) continue
    const parts = rel.split('/')
    if (parts.length < 2) continue
    const folder = parts[0]
    const file = parts[parts.length - 1]
    if (file.startsWith('_')) continue
    if (/^(_?K\s|K\s)/i.test(file)) continue
    if (/SAL\.md$/i.test(file)) continue

    const { data, body } = parseFrontmatter(f.content)
    const tags = tagList(data)
    const hasStatus = tags.some((t) => t === 'todo' || t === 'done' || t === 'suspended')
    const looksLikeItem = /^\d{4}-\d{2}-\d{2}/.test(file) || hasStatus
    if (!looksLikeItem) {
      report.skipped += 1
      continue
    }

    const projectId =
      projectIdByKey.get(folder) ||
      projectIdByKey.get(wikiTarget(data.project) ?? '') ||
      null
    if (!projectId) {
      report.skipped += 1
      continue
    }

    const clusterFolder = parts.length >= 3 ? parts.slice(0, -1).join('/') : null
    const temaId = clusterFolder ? temaIdByKey.get(clusterFolder) ?? null : null
    const title = stripExt(file).replace(/^\d{4}-\d{2}-\d{2}\s+\d{4}\s+/, '').trim() || stripExt(file)
    const status = statusFromTags(tags)
    const stage = stageFromFm(data)
    const start = asString(data.start).replace(' ', 'T') || null
    const end = asString(data.end).replace(' ', 'T') || null
    const due = asString(data.due).replace(' ', 'T') || null
    const created = start || nowIso()
    const id = uuid()

    run(
      `INSERT INTO items (
        id, project_id, tema_id, title, body, status, priority,
        start_at, end_at, due_at, created_at, updated_at
      ) VALUES (
        :id, :project_id, :tema_id, :title, :body, :status, :priority,
        :start_at, :end_at, :due_at, :created_at, :updated_at
      )`,
      {
        ':id': id,
        ':project_id': projectId,
        ':tema_id': temaId,
        ':title': title,
        ':body': scrubSecrets(body.trim()).slice(0, 20000),
        ':status': status,
        ':priority': priorityToInt(priorityFromFm(data)),
        ':start_at': start,
        ':end_at': end || null,
        ':due_at': due || null,
        ':created_at': created.length === 10 ? `${created}T00:00:00` : created,
        ':updated_at': nowIso(),
      },
    )
    // Legacy item frontmatter stage → promote onto Tema (most advanced wins).
    if (temaId && stage) {
      const curStmt = db.prepare(`SELECT stage FROM temi WHERE id = :id`)
      curStmt.bind({ ':id': temaId })
      let curMapped: TemaStage | null = null
      if (curStmt.step()) {
        const raw = curStmt.getAsObject().stage
        const s = raw == null || raw === '' ? null : String(raw)
        if (
          s === 'think' ||
          s === 'sviluppo' ||
          s === 'collaudo' ||
          s === 'produzione'
        ) {
          curMapped = s
        }
      }
      curStmt.free()
      if (stageRank(stage) > stageRank(curMapped)) {
        run(`UPDATE temi SET stage = :stage WHERE id = :id`, {
          ':id': temaId,
          ':stage': stage,
        })
      }
    }
    report.items += 1
  }

  persistDatabase()
  return report
}
