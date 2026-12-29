/** Finding accounts, projects, Items, notes… by name, then by the text written in them. */
import { listKnowledgeFields, listAllKnowledgePages, listProjectsWithKnowledge } from '../db/knowledge'
import { listBookPages, listBooks } from '../db/books'
import { listNotes } from '../db/notes'
import { listProgressReports } from '../db/progress'
import type {
  Item,
  NavSelection,
  Tree,
  TreeProject,
} from '../db/types'
import { tr } from './i18n/tr'
import { compareItems } from './sort'
import { projectItems } from './tree'

export type SwitcherHit = {
  id: string
  kind: 'account' | 'project' | 'topic' | 'item' | 'knowledge' | 'note' | 'book-page' | 'progress-report'
  /** Text searched too, below any match of name or subtitle. */
  body?: string
  title: string
  subtitle: string
  selection: NavSelection
  /** Present for item hits — keeps search ties on the shared item order. */
  itemSort?: { item: Item; stage: string | null }
}

const KIND_ORDER: SwitcherHit['kind'][] = [
  'account',
  'project',
  'topic',
  'item',
  'knowledge',
  'note',
  'book-page',
  'progress-report',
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

/** What is found by its text comes after every name, and first what was kept to be found again. */
const bodyScore = (kind: SwitcherHit['kind']) => (kind === 'book-page' || kind === 'knowledge' ? 25 : 20)

/** Whether every word is in the text, its links to other pages counted by their name only. */
function isInBody(query: string, body: string): boolean {
  const text = normalize(body.replace(/\]\(twice:[^)]*\)/g, ']'))
  return normalize(query).split(/\s+/).every((word) => text.includes(word))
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
    body: project.summary,
    selection: { kind: 'project', id: project.id },
  })
  for (const topic of project.topics) {
    hits.push({
      id: `topic:${topic.id}`,
      kind: 'topic',
      title: topic.title,
      subtitle: accountLabel ? `${accountLabel} · ${project.name}` : project.name,
      body: topic.notes,
      selection: { kind: 'topic', id: topic.id },
    })
  }
  for (const { item, topic } of projectItems(project)) {
    hits.push({
      id: `item:${item.id}`,
      kind: 'item',
      title: item.title,
      subtitle: topic ? `${project.name} · ${topic.title}` : tr('{0} · Quick Items', project.name),
      body: item.body,
      selection: { kind: 'item', id: item.id },
      itemSort: { item, stage: topic?.stage ?? null },
    })
  }
}

export function buildHits(tree: Tree): SwitcherHit[] {
  const hits: SwitcherHit[] = []
  for (const account of tree.accounts) {
    hits.push({
      id: `account:${account.id}`,
      kind: 'account',
      title: account.name,
      subtitle: tr('Account'),
      body: account.notes,
      selection: { kind: 'account', id: account.id },
    })
    for (const project of account.projects) {
      pushProjectHits(hits, project, account.name)
    }
  }
  for (const project of tree.unassigned) {
    pushProjectHits(hits, project, '')
  }

  for (const { projectId, name } of listProjectsWithKnowledge()) {
    const body = listKnowledgeFields(projectId)
      .map((f) => `${f.name}: ${f.value}`)
      .join('\n')
    if (!body) continue
    hits.push({
      id: `knowledge:${projectId}`,
      kind: 'knowledge',
      title: tr('Properties'),
      subtitle: `${tr('Knowledge')} · ${name}`,
      body,
      selection: { kind: 'knowledge', id: projectId },
    })
  }

  for (const page of listAllKnowledgePages()) {
    hits.push({
      id: `knowledge:${page.id}`,
      kind: 'knowledge',
      title: page.title,
      subtitle: `${tr('Knowledge')} · ${page.project_name}`,
      body: page.body,
      selection: { kind: 'knowledge', id: page.project_id, pageId: page.id },
    })
  }

  for (const note of listNotes()) {
    hits.push({
      id: `note:${note.id}`,
      kind: 'note',
      title: note.title || tr('Untitled note'),
      subtitle: tr('Notes'),
      body: note.body,
      selection: { kind: 'note', id: note.id },
    })
  }

  const books = new Map(listBooks().map((book) => [book.id, book.title]))
  for (const bookPage of listBookPages()) {
    const book = bookPage.book_id && books.get(bookPage.book_id)
    hits.push({
      id: `book-page:${bookPage.id}`,
      kind: 'book-page',
      title: bookPage.title || tr('Untitled page'),
      subtitle: book ? `${tr('Books')} · ${book}` : tr('Books'),
      body: bookPage.body,
      selection: { kind: 'book-page', id: bookPage.id },
    })
  }

  for (const report of listProgressReports()) {
    hits.push({
      id: `progress-report:${report.id}`,
      kind: 'progress-report',
      title: report.day,
      subtitle: tr('Progress'),
      selection: { kind: 'progress-report', id: report.id },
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
        (hit.body && isInBody(query, hit.body) ? bodyScore(hit.kind) : 0),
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
