import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { listLessons, listPastDailyNotes, listSals } from '../db/queries'
import type {
  Item,
  NavSelection,
  TemaStage,
  TreeAccount,
  TreeProject,
} from '../db/types'
import { compareItems } from '../lib/itemSort'
import { shortcutLabel } from '../lib/shortcutPref'
import {
  IconAccount,
  IconBook,
  IconItem,
  IconPage,
  IconProject,
  IconSal,
  IconTema,
} from './KindIcons'
import { tr } from '../lib/i18n/tr'

export type SwitcherHit = {
  id: string
  kind: 'account' | 'project' | 'tema' | 'item' | 'note' | 'lesson' | 'sal'
  title: string
  subtitle: string
  selection: NavSelection
  /** Present for item hits — keeps search ties on the shared item order. */
  itemSort?: { item: Item; stage: TemaStage | null }
}

type Props = {
  tree: TreeAccount[]
  unassignedProjects?: TreeProject[]
  tick: number
  /** When false, omit Account hits (solo workspace). */
  accountsEnabled?: boolean
  onOpen: (selection: NavSelection) => void
  onClose: () => void
}

const KIND_ORDER: SwitcherHit['kind'][] = [
  'account',
  'project',
  'tema',
  'item',
  'note',
  'lesson',
  'sal',
]

const KIND_LABEL: Record<SwitcherHit['kind'], string> = {
  account: 'Account',
  project: 'Project',
  tema: 'Topic',
  item: 'Item',
  note: 'Notes',
  lesson: 'Learn',
  sal: 'Progress',
}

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

function buildHits(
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

  for (const note of listPastDailyNotes()) {
    hits.push({
      id: `note:${note.id}`,
      kind: 'note',
      title: note.title || tr('Untitled note'),
      subtitle:
        note.kind === 'knowledge'
          ? tr('Knowledge')
          : note.kind === 'question'
            ? tr('Question')
            : note.kind === 'daily'
              ? tr('Daily note')
              : note.kind === 'quick'
                ? tr('Quick note')
                : tr('Notes'),
      selection: { kind: 'note', id: note.id },
    })
  }

  for (const lesson of listLessons()) {
    hits.push({
      id: `lesson:${lesson.id}`,
      kind: 'lesson',
      title: lesson.title || tr('Untitled lesson'),
      subtitle: tr('Learn'),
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

function KindIcon({ kind }: { kind: SwitcherHit['kind'] }) {
  const className = 'quick-switcher-kind-icon'
  switch (kind) {
    case 'account':
      return <IconAccount className={className} />
    case 'project':
      return <IconProject className={className} />
    case 'tema':
      return <IconTema className={className} />
    case 'item':
      return <IconItem className={className} status="todo" />
    case 'note':
      return <IconPage className={className} />
    case 'lesson':
      return <IconBook className={className} />
    case 'sal':
      return <IconSal className={className} />
  }
}

export function QuickSwitcher({
  tree,
  unassignedProjects = [],
  tick,
  accountsEnabled = true,
  onOpen,
  onClose,
}: Props) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const catalog = useMemo(
    () => buildHits(tree, unassignedProjects, accountsEnabled),
    [tree, unassignedProjects, accountsEnabled, tick],
  )

  const results = useMemo(() => {
    const scored = catalog
      .map((hit) => ({
        hit,
        score: scoreMatch(query, hit.title, hit.subtitle),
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
      .slice(0, 50)
      .map((r) => r.hit)
    return scored
  }, [catalog, query])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    setActive(0)
  }, [query])

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-index="${active}"]`,
    )
    el?.scrollIntoView({ block: 'nearest' })
  }, [active, results])

  const choose = (hit: SwitcherHit) => {
    onOpen(hit.selection)
    onClose()
  }

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (results.length === 0) return
      setActive((i) => (i + 1) % results.length)
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (results.length === 0) return
      setActive((i) => (i - 1 + results.length) % results.length)
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      const hit = results[active]
      if (hit) choose(hit)
    }
  }

  return (
    <div
      className="quick-switcher-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="quick-switcher"
        role="dialog"
        aria-modal="true"
        aria-label={tr('Quick switcher')}
        onKeyDown={onKeyDown}
      >
        <input
          ref={inputRef}
          className="quick-switcher-input"
          type="search"
          placeholder={tr('Find account, project, topic, Item, note…')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-autocomplete="list"
          aria-controls="quick-switcher-list"
          autoComplete="off"
          spellCheck={false}
        />
        <ul
          id="quick-switcher-list"
          className="quick-switcher-list"
          role="listbox"
          ref={listRef}
        >
          {results.length === 0 ? (
            <li className="quick-switcher-empty muted">{tr('No matches')}</li>
          ) : (
            results.map((hit, index) => (
              <li key={hit.id} role="option" aria-selected={index === active}>
                <button
                  type="button"
                  data-index={index}
                  className={
                    index === active
                      ? 'quick-switcher-row active'
                      : 'quick-switcher-row'
                  }
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(hit)}
                >
                  <span className="quick-switcher-kind" title={tr(KIND_LABEL[hit.kind])}>
                    <KindIcon kind={hit.kind} />
                    <span className="quick-switcher-kind-label">
                      {tr(KIND_LABEL[hit.kind])}
                    </span>
                  </span>
                  <span className="quick-switcher-text">
                    <span className="quick-switcher-title">{hit.title}</span>
                    <span className="quick-switcher-sub muted small">
                      {hit.subtitle}
                    </span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
        <p className="quick-switcher-hint muted small">{tr('↑↓ navigate · Enter open · Esc close · ')}{shortcutLabel('quickSwitcher')}
        </p>
      </div>
    </div>
  )
}
