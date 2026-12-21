import type { NoteKind } from '../db/types'

const KEY_V2 = 'twice.notesListFilter.v2'
/** Legacy enum filter: all | knowledge | question | both | neither. */
const KEY_V1 = 'twice.notesListFilter.v1'
/** Legacy boolean knowledge-only filter. */
const LEGACY_KNOWLEDGE_KEY = 'twice.notesKnowledgeFilter.v1'

const ALL_KINDS: NoteKind[] = ['knowledge', 'question', 'quick', 'daily']

/**
 * Notes list chip filter: selected kinds to include.
 * Empty array = show every note (0 chips on).
 */
export type NotesListFilter = NoteKind[]

function isNoteKind(value: unknown): value is NoteKind {
  return (
    value === 'knowledge' ||
    value === 'question' ||
    value === 'quick' ||
    value === 'daily'
  )
}

function normalizeKinds(kinds: NoteKind[]): NotesListFilter {
  const seen = new Set<NoteKind>()
  const out: NotesListFilter = []
  for (const kind of ALL_KINDS) {
    if (kinds.includes(kind) && !seen.has(kind)) {
      seen.add(kind)
      out.push(kind)
    }
  }
  return out
}

function parseV2(raw: string | null): NotesListFilter | null {
  if (raw == null) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    if (!parsed.every(isNoteKind)) return null
    return normalizeKinds(parsed)
  } catch {
    return null
  }
}

function migrateFromV1(raw: string | null): NotesListFilter | null {
  if (raw === 'all') return []
  if (raw === 'knowledge') return ['knowledge']
  if (raw === 'question') return ['question']
  if (raw === 'both') return ['knowledge', 'question']
  if (raw === 'neither') return ['daily', 'quick']
  return null
}

/** Notes list chip filter (persisted as kind set). */
export function loadNotesListFilterPref(): NotesListFilter {
  try {
    const v2 = parseV2(localStorage.getItem(KEY_V2))
    if (v2 !== null) return v2
    const fromV1 = migrateFromV1(localStorage.getItem(KEY_V1))
    if (fromV1 !== null) {
      saveNotesListFilterPref(fromV1)
      return fromV1
    }
    const legacy = localStorage.getItem(LEGACY_KNOWLEDGE_KEY)
    if (legacy === '1' || legacy === 'true') {
      const knowledgeOnly: NotesListFilter = ['knowledge']
      saveNotesListFilterPref(knowledgeOnly)
      return knowledgeOnly
    }
  } catch {
    /* ignore */
  }
  return []
}

export function saveNotesListFilterPref(filter: NotesListFilter): void {
  try {
    localStorage.setItem(KEY_V2, JSON.stringify(normalizeKinds(filter)))
  } catch {
    /* ignore */
  }
}

export function notesFilterIncludes(
  filter: NotesListFilter,
  kind: NoteKind,
): boolean {
  return filter.includes(kind)
}

/** Toggle one kind chip; empty selection means show all. */
export function toggleNotesFilterKind(
  filter: NotesListFilter,
  kind: NoteKind,
): NotesListFilter {
  if (filter.includes(kind)) {
    return normalizeKinds(filter.filter((k) => k !== kind))
  }
  return normalizeKinds([...filter, kind])
}
