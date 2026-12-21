#!/usr/bin/env node
/**
 * LOCAL-ONLY vault seed. Writes base64 SQLite dump under os.tmpdir() (never the repo).
 * Do NOT commit output. Do NOT copy into apps/ or git.
 *
 * Usage:
 *   node scripts/seed-local-from-zip.mjs [/path/to/struttura-sanitized.zip]
 *
 * Zip extract works cross-platform:
 *   - Windows: PowerShell Expand-Archive
 *   - Unix: unzip when available, else PowerShell if present
 */
import { createRequire } from 'node:module'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const initSqlJs = require('sql.js')
const { v4: uuid } = require('uuid')

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const zipDefault =
  '/cursor/stores/self/uploads/struttura-sanitized.zip'
const zipPath = process.argv[2] || zipDefault
const outPath =
  process.env.TWICE_SEED_OUT || path.join(os.tmpdir(), 'twice-local-seed.b64')
const extractDir = fs.mkdtempSync(path.join(os.tmpdir(), 'twice-vault-'))

if (!fs.existsSync(zipPath)) {
  console.error('Zip not found:', zipPath)
  process.exit(1)
}

function commandExists(cmd) {
  const probe = process.platform === 'win32' ? 'where' : 'which'
  const r = spawnSync(probe, [cmd], { encoding: 'utf8' })
  return r.status === 0
}

/** Cross-platform unzip — no unzip.exe required on Windows. */
function extractZip(zip, dest) {
  const absZip = path.resolve(zip)
  const absDest = path.resolve(dest)

  if (process.platform === 'win32' || !commandExists('unzip')) {
    // PowerShell Expand-Archive (Windows / pwsh)
    const ps =
      process.platform === 'win32'
        ? commandExists('pwsh')
          ? 'pwsh'
          : 'powershell'
        : commandExists('pwsh')
          ? 'pwsh'
          : null
    if (!ps) {
      if (commandExists('unzip')) {
        execFileSync('unzip', ['-q', '-o', absZip, '-d', absDest], {
          stdio: 'inherit',
        })
        return 'unzip'
      }
      throw new Error(
        'No unzip tool found. On Windows install PowerShell, or add unzip to PATH.',
      )
    }
    execFileSync(
      ps,
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Expand-Archive -LiteralPath '${absZip.replace(/'/g, "''")}' -DestinationPath '${absDest.replace(/'/g, "''")}' -Force`,
      ],
      { stdio: 'inherit' },
    )
    return ps
  }

  execFileSync('unzip', ['-q', '-o', absZip, '-d', absDest], {
    stdio: 'inherit',
  })
  return 'unzip'
}

console.log('Extracting (local tmp only):', zipPath, '→', extractDir)
const extractor = extractZip(zipPath, extractDir)
console.log('Extracted with:', extractor)

function walk(dir, base = dir, acc = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) walk(full, base, acc)
    else if (/\.md$/i.test(name)) {
      acc.push({
        path: path.relative(base, full).replace(/\\/g, '/'),
        content: fs.readFileSync(full, 'utf8'),
      })
    }
  }
  return acc
}

const files = walk(extractDir)
console.log('Markdown files:', files.length)

// Minimal scrub (keep in sync with src/lib/scrubSecrets.ts intent)
function scrub(text) {
  return String(text)
    .replace(/\b(?:password|passwd|pwd|secret|api[_-]?key|token|bearer)\s*[:=]\s*\S+/gi, '[REDACTED]')
    .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, '[REDACTED]')
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, '[REDACTED]')
}

const SCHEMA = fs.readFileSync(path.join(root, 'src/db/schema.ts'), 'utf8')
const schemaMatch = SCHEMA.match(/export const SCHEMA_SQL = `([\s\S]*?)`/)
if (!schemaMatch) {
  console.error('Could not read SCHEMA_SQL')
  process.exit(1)
}
const schemaSql = schemaMatch[1]

const wasmPath = path.join(root, 'node_modules/sql.js/dist/sql-wasm.wasm')
const SQL = await initSqlJs({
  locateFile: () => wasmPath,
})
const db = new SQL.Database()
db.run(schemaSql)

// Reuse browser import by spawning tsx against a tiny runner that uses project modules
const runner = `
import { readFileSync, writeFileSync } from 'node:fs'
import initSqlJs from 'sql.js'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const wasm = require.resolve('sql.js/dist/sql-wasm.wasm')
const files = JSON.parse(readFileSync(${JSON.stringify(path.join(extractDir, '_files.json'))}, 'utf8'))
import { SCHEMA_SQL } from '../src/db/schema.ts'
import { importObsidianVault } from '../src/db/obsidianImport.ts'
import * as client from '../src/db/client.ts'

const SQL = await initSqlJs({ locateFile: () => wasm })
const db = new SQL.Database()
db.run(SCHEMA_SQL)
// Monkey-patch client db
client.getDatabase = () => db
client.persistDatabase = () => {}
const report = importObsidianVault(files, { replace: true })
const b64 = Buffer.from(db.export()).toString('base64')
writeFileSync(${JSON.stringify(outPath)}, b64)
console.log(JSON.stringify(report))
`

fs.writeFileSync(
  path.join(extractDir, '_files.json'),
  JSON.stringify(
    files.map((f) => ({ ...f, content: scrub(f.content) })),
  ),
)

// Fallback inline importer if tsx unavailable — simple account/project MoC/item heuristic
function nowIso() {
  return new Date().toISOString().slice(0, 19)
}
function run(sql, params = {}) {
  db.run(sql, params)
}

const projectIdByKey = new Map()
const accountIdByName = new Map()
let accounts = 0
let projects = 0
let temi = 0
let items = 0

for (const f of files) {
  const p = f.path.replace(/\\/g, '/')
  if (!/\/Projects\//i.test(p) && !/^Projects\//i.test(p)) continue
  const rel = p.replace(/^.*\/Projects\//i, '').replace(/^Projects\//i, '')
  const parts = rel.split('/')
  if (parts.length === 2 && parts[1].startsWith('_') && parts[1].endsWith('.md')) {
    // MoC — never treat _SAL / underscore archives as projects
    const folder = parts[0]
    if (folder.startsWith('_') || /^_?sal$/i.test(folder)) continue
    const body = scrub(f.content)
    const accountMatch = body.match(/account:\s*["']?\[\[([^\]]+)\]\]/i)
    const fromFolder = folder.match(/^(.+?)\s+[-–—]\s+/)
    const accountName = (
      accountMatch?.[1] ||
      fromFolder?.[1] ||
      'Imported'
    ).trim()
    let accountId = accountIdByName.get(accountName)
    if (!accountId) {
      accountId = uuid()
      accountIdByName.set(accountName, accountId)
      run(
        `INSERT INTO accounts (id, name, active, notes, created_at) VALUES (?, ?, 1, '', ?)`,
        [accountId, accountName, nowIso()],
      )
      accounts += 1
    }
    const projectId = uuid()
    // Keep Obsidian folder label (e.g. "Coldiretti - CAA") — matches SAL ## headings
    const name = folder.replace(/^_/, '')
    run(
      `INSERT INTO projects (id, account_id, name, summary, start_date, end_date, gitlab_url, created_at)
       VALUES (?, ?, ?, ?, NULL, NULL, NULL, ?)`,
      [projectId, accountId, name, scrub(body).slice(0, 4000), nowIso()],
    )
    projectIdByKey.set(folder, projectId)
    projects += 1
  }
}

const temaIdByFolder = new Map()
for (const f of files) {
  const p = f.path.replace(/\\/g, '/')
  const rel = p.replace(/^.*\/Projects\//i, '')
  const parts = rel.split('/')
  const file = parts[parts.length - 1] || ''
  if (parts.length < 3) continue
  if (!/^(_?K\s|K\s)/i.test(file)) continue
  const folder = parts[0]
  const projectId = projectIdByKey.get(folder)
  if (!projectId) continue
  const temaId = uuid()
  const title = file.replace(/\.md$/i, '').replace(/^_?K\s+/i, '').replace(/^\d{4}-\d{2}-\d{2}\s+\d{4}\s+/, '')
  const t = nowIso()
  run(
    `INSERT INTO temi (id, project_id, title, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [temaId, projectId, title || file, scrub(f.content).slice(0, 8000), t, t],
  )
  temaIdByFolder.set(parts.slice(0, -1).join('/'), temaId)
  temi += 1
}

for (const f of files) {
  const p = f.path.replace(/\\/g, '/')
  const rel = p.replace(/^.*\/Projects\//i, '')
  const parts = rel.split('/')
  const file = parts[parts.length - 1] || ''
  if (parts.length < 2) continue
  if (file.startsWith('_')) continue
  if (/^(_?K\s|K\s)/i.test(file)) continue
  // SAL archive / daily SAL notes are not items
  if (/SAL\.md$/i.test(file) || parts[0] === '_SAL' || /^_SAL$/i.test(parts[0])) continue
  const head = f.content.slice(0, 400)
  const hasStatus = /#(?:todo|done|suspended)\b/i.test(head) || /tags:[\s\S]{0,80}(?:todo|done|suspended)/i.test(head)
  if (!/^\d{4}-\d{2}-\d{2}/.test(file) && !hasStatus) continue
  const projectId = projectIdByKey.get(parts[0])
  if (!projectId) continue
  const temaId =
    parts.length >= 3 ? temaIdByFolder.get(parts.slice(0, -1).join('/')) || null : null
  const title = file.replace(/\.md$/i, '').replace(/^\d{4}-\d{2}-\d{2}\s+\d{4}\s+/, '')
  let status = 'todo'
  if (/#done\b/i.test(head) || /tags:[\s\S]*done/i.test(head)) status = 'done'
  if (/#suspended\b/i.test(head)) status = 'suspended'
  let stage = null
  if (/collaudo:\s*true/i.test(head)) stage = 'collaudo'
  else if (/produzione:\s*true/i.test(head)) stage = 'produzione'
  else if (/sviluppo:\s*true/i.test(head)) stage = 'sviluppo'
  // Levels 1|2|3 (1=top, 2=default, 3=lowest). Also high|medium|low / top_priority.
  let priority = 2
  const priMatch = head.match(/priority:\s*(high|medium|low|\d+)/i)
  if (priMatch) {
    const v = priMatch[1].toLowerCase()
    if (v === 'high') priority = 1
    else if (v === 'medium') priority = 2
    else if (v === 'low' || v === '0') priority = 3
    else if (v === '1' || v === '2' || v === '3') priority = Number(v)
    else priority = 2
  } else if (/top_priority:\s*true/i.test(head)) {
    priority = 1
  }
  const id = uuid()
  const t = nowIso()
  run(
    `INSERT INTO items (id, project_id, tema_id, title, body, status, stage, priority, start_at, end_at, due_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
    [
      id,
      projectId,
      temaId,
      title || file,
      scrub(f.content).slice(0, 20000),
      status,
      stage,
      priority,
      t,
      t,
      t,
    ],
  )
  items += 1
}

// Import Obsidian SAL archive (_SAL/*.md + root * SAL.md) into sals / sal_entries
let sals = 0
let salEntries = 0
const usedDays = new Set()
const SAL_COLORS = [
  '#c9a227',
  '#6b8f71',
  '#5b7c99',
  '#a67c52',
  '#8b6b9e',
  '#b85c38',
]

function parseSalDoc(raw) {
  const text = String(raw).replace(/^\uFEFF/, '')
  let body = text
  let day = null
  if (text.startsWith('---')) {
    const end = text.indexOf('\n---', 3)
    if (end >= 0) {
      const yaml = text.slice(3, end)
      const m = yaml.match(/created_at:\s*(\d{4}-\d{2}-\d{2})/)
      if (m) day = m[1]
      body = text.slice(end + 4).replace(/^\n+/, '').trim()
    }
  }
  const sections = []
  const parts = body.split(/^##\s+/m)
  for (const part of parts.slice(1)) {
    const nl = part.indexOf('\n')
    const heading = (nl < 0 ? part : part.slice(0, nl)).trim()
    const rest = nl < 0 ? '' : part.slice(nl + 1)
    if (!heading) continue
    const flags = {
      hot: 0,
      developments: 0,
      uat: 0,
      in_production: 0,
    }
    const noteLines = []
    for (const line of rest.split('\n')) {
      const check = line.match(/^\s*-\s*\[([ xX])\]\s*\*\*([^*]+)\*\*/)
      if (check) {
        const on = check[1].toLowerCase() === 'x' ? 1 : 0
        const key = check[2].trim().toUpperCase()
        if (key === 'HOT') flags.hot = on
        else if (key === 'SVILUPPI' || key === 'SVILUPPO') flags.developments = on
        else if (key === 'UAT' || key === 'COLLAUDO') flags.uat = on
        else if (
          key === 'IN ESERCIZIO' ||
          key === 'IN PRODUZIONE' ||
          key === 'PRODUZIONE'
        )
          flags.in_production = on
        // Legacy CLOSED/CHIUSO/COMPLETA ignored
        continue
      }
      noteLines.push(line)
    }
    sections.push({
      heading,
      notes: noteLines.join('\n').trim(),
      flags,
    })
  }
  return { day, body, sections }
}

function normName(s) {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const projectRows = db.exec('SELECT id, name FROM projects')
const projectList = []
if (projectRows[0]) {
  for (const row of projectRows[0].values) {
    projectList.push({ id: row[0], name: row[1] })
  }
}

function matchProject(heading) {
  let key = normName(heading)
  if (key === 'coldiretti portale del dipendente') {
    key = 'coldiretti scrivania del dipendente'
  }
  for (const p of projectList) {
    if (normName(p.name) === key) return p.id
  }
  return null
}

for (const f of files) {
  const p = f.path.replace(/\\/g, '/')
  const rel = p.replace(/^.*\/Projects\//i, '').replace(/^Projects\//i, '')
  const parts = rel.split('/')
  const file = parts[parts.length - 1] || ''
  const inArchive = parts[0] === '_SAL'
  const isRootSal = parts.length === 1 && /SAL\.md$/i.test(file)
  const isArchiveSal =
    inArchive && parts.length === 2 && /SAL\.md$/i.test(file) && !file.startsWith('_')
  if (!isRootSal && !isArchiveSal) continue

  const parsed = parseSalDoc(scrub(f.content))
  let day =
    parsed.day ||
    (file.match(/^(\d{4}-\d{2}-\d{2})/) || [])[1] ||
    null
  if (!day) continue
  let dayKey = day
  let n = 2
  while (usedDays.has(dayKey)) {
    dayKey = `${day}.${n}`
    n += 1
  }
  usedDays.add(dayKey)
  const salId = uuid()
  const t = `${day}T00:00:00`
  run(
    `INSERT INTO sals (id, day, title, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [salId, dayKey, `${day} SAL`, parsed.body.slice(0, 20000), t, t],
  )
  sals += 1
  let sortOrder = 0
  for (const section of parsed.sections) {
    const projectId = matchProject(section.heading)
    if (!projectId) continue
    run(
      `INSERT INTO sal_entries (
        id, sal_id, project_id, hot, developments, uat, in_production, closed,
        notes, color, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        uuid(),
        salId,
        projectId,
        section.flags.hot,
        section.flags.developments,
        section.flags.uat,
        section.flags.in_production,
        0,
        section.notes.slice(0, 8000),
        SAL_COLORS[sortOrder % SAL_COLORS.length],
        sortOrder,
      ],
    )
    salEntries += 1
    sortOrder += 1
  }
}

const exported = db.export()
const b64 = Buffer.from(exported).toString('base64')
fs.writeFileSync(outPath, b64)
console.log(
  JSON.stringify({
    outPath,
    bytes: exported.length,
    accounts,
    projects,
    temi,
    items,
    sals,
    salEntries,
    note: 'LOCAL ONLY — do not commit or sync this file',
  }),
)

// cleanup extract (keep outPath)
fs.rmSync(extractDir, { recursive: true, force: true })
console.log('Removed temp extract dir. Seed dump is local-only at', outPath)
