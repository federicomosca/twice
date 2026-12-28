/** Finding accounts, projects, Items, notes… by name. */
import { listManualFields, listAllManualPages, listProjectsWithManual } from '../db/manual'
import { listLessons, listPastDailyNotes, listSals } from '../db/queries'
import type {
  Item,
  NavSelection,
  TemaStage,
  TreeAccount,
  TreeProject,
} from '../db/types'
import { tr } from './i18n/tr'
import { compareItems } from './itemSort'

export type SwitcherHit = {
  id: string
  kind: 'account' | 'project' | 'tema' | 'item' | 'manual' | 'note' | 'lesson' | 'sal'
  /** Text searched too, below any match of name or subtitle. */
  body?: string
  title: string
  subtitle: string
  selection: NavSelection
  /** Present for item hits — keeps search ties on the shared item order. */
  itemSort?: { item: Item; stage: TemaStage | null }
}

const KIND_ORDER: SwitcherHit['kind'][] = [
  'account',
  'project',
  'tema',
  'item',
  'manual',
  'note',
  'lesson',
  'sal',
]

function normalize(s: string): string {
  return s.trim().toLowerCase()
}

function scoreMatch(query: string, title: string, subtitle: string): number {
  if (!query) return 1
  const q = normalize(query)
  const t = normalize(title)
  const sub = normalize(subtitle)
  if (t === q) return 100
  if (t.startsWith(q)) return 80
  if (t.includes(q)) return 60
  if (sub.includes(q)) return 30
  // Multi-token: every token must appear in title or subtitle
  const tokens = q.split(/\s+/).filter(Boolean)
  if (tokens.length > 1 && tokens.every((tok) => t.includes(tok) || sub.includes(tok))) {
    return 40
  }
  return 0
}

function pushProjectHits(
  hits: SwitcherHit[],
  project: TreeProject,
  accountLabel: string,
) {
  hits.push({
    id: `project:${project.id}`,
    kind: 'project',
    title: project.name,
    subtitle: accountLabel || tr('No account'),
    selection: { kind: 'project', id: project.id },
  })
  for (const tema of project.temi) {
    hits.push({
      id: `tema:${tema.id}`,
      kind: 'tema',
      title: tema.title,
      subtitle: accountLabel
        ? `${accountLabel} · ${project.name}`
        : project.name,
      selection: { kind: 'tema', id: tema.id },
    })
    for (const item of tema.items) {
      hits.push({
        id: `item:${item.id}`,
        kind: 'item',
        title: item.title,
        subtitle: `${project.name} · ${tema.title}`,
        selection: { kind: 'item', id: item.id },
        itemSort: { item, stage: tema.stage },
      })
    }
  }
  for (const item of project.looseItems) {
    hits.push({
      id: `item:${item.id}`,
      kind: 'item',
      title: item.title,
      subtitle: tr('{0} · Quick Items', project.name),
      selection: { kind: 'item', id: item.id },
      itemSort: { item, stage: null },
    })
  }
}

export function buildHits(
  tree: TreeAccount[],
  unassigned: TreeProject[] = [],
  accountsEnabled = true,
): SwitcherHit[] {
  const hits: SwitcherHit[] = []
  for (const account of tree) {
    if (accountsEnabled) {
      hits.push({
        id: `account:${account.id}`,
        kind: 'account',
        title: account.name,
        subtitle: tr('Account'),
        selection: { kind: 'account', id: account.id },
      })
    }
    for (const project of account.projects) {
      pushProjectHits(
        hits,
        project,
        accountsEnabled ? account.name : '',
      )
    }
  }
  for (const project of unassigned) {
    pushProjectHits(hits, project, '')
  }

  for (const { projectId, name } of listProjectsWithManual()) {
    const body = listManualFields(projectId)
      .map((f) => `${f.name}: ${f.value}`)
      .join('\n')
    if (!body) continue
    hits.push({
      id: `manual:${projectId}`,
      kind: 'manual',
      title: tr('Properties'),
      subtitle: `${tr('Knowledge')} · ${name}`,
      body,
      selection: { kind: 'manual', id: projectId },
    })
  }

  for (const page of listAllManualPages()) {
    hits.push({
      id: `manual:${page.id}`,
      kind: 'manual',
      title: page.title,
      subtitle: `${tr('Knowledge')} · ${page.project_name}`,
      body: page.body,
      selection: { kind: 'manual', id: page.project_id, pageId: page.id },
    })
  }

  for (const note of listPastDailyNotes()) {
    hits.push({
      id: `note:${note.id}`,
      kind: 'note',
      title: note.title || tr('Untitled note'),
      subtitle: tr('Notes'),
      selection: { kind: 'note', id: note.id },
    })
  }

  for (const lesson of listLessons()) {
    hits.push({
      id: `lesson:${lesson.id}`,
      kind: 'lesson',
      title: lesson.title || tr('Untitled page'),
      subtitle: tr('Books'),
      selection: { kind: 'lesson', id: lesson.id },
    })
  }

  for (const sal of listSals()) {
    hits.push({
      id: `sal:${sal.id}`,
      kind: 'sal',
      title: sal.day,
      subtitle: tr('Progress'),
      selection: { kind: 'sal', id: sal.id },
    })
  }

  return hits
}

/** Best matches first; ties by kind, then the shared Item order, then name. */
export function rankHits(
  catalog: SwitcherHit[],
  query: string,
  limit: number,
): SwitcherHit[] {
  return catalog
    .map((hit) => ({
      hit,
      score:
        scoreMatch(query, hit.title, hit.subtitle) ||
        (hit.body && normalize(hit.body).includes(normalize(query)) ? 20 : 0),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      const ka = KIND_ORDER.indexOf(a.hit.kind)
      const kb = KIND_ORDER.indexOf(b.hit.kind)
      if (ka !== kb) return ka - kb
      if (a.hit.itemSort && b.hit.itemSort) {
        return compareItems(
          a.hit.itemSort.item,
          b.hit.itemSort.item,
          a.hit.itemSort.stage,
          b.hit.itemSort.stage,
        )
      }
      return a.hit.title.localeCompare(b.hit.title)
    })
    .slice(0, limit)
    .map((r) => r.hit)
}
