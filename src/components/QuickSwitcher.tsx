import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import type { NavSelection, TreeAccount, TreeProject } from '../db/types'
import { buildHits, rankHits, type SwitcherHit } from '../lib/quickSearch'
import { shortcutLabel } from '../lib/shortcutPref'
import {
  IconAccount,
  IconBook,
  IconItem,
  IconPage,
  IconProject,
  IconSal,
  IconTema,
  IconManual,
} from './KindIcons'
import { tr } from '../lib/i18n/tr'

type Props = {
  tree: TreeAccount[]
  unassignedProjects?: TreeProject[]
  tick: number
  /** When false, omit Account hits (solo workspace). */
  accountsEnabled?: boolean
  onOpen: (selection: NavSelection) => void
  onClose: () => void
}

const KIND_LABEL: Record<SwitcherHit['kind'], string> = {
  account: 'Account',
  project: 'Project',
  tema: 'Topic',
  item: 'Item',
  manual: 'Knowledge',
  note: 'Notes',
  lesson: 'Books',
  sal: 'Progress',
}

function KindIcon({ kind }: { kind: SwitcherHit['kind'] }) {
  const className = 'quick-switcher-kind-icon'
  switch (kind) {
    case 'manual':
      return <IconManual className={className} />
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

  const results = useMemo(
    () => rankHits(catalog, query, 50),
    [catalog, query],
  )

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
