import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useApp } from '../../app/AppContext'
import { tr } from '../../lib/i18n/tr'
import { buildHits, rankHits, type SwitcherHit } from '../../lib/quickSearch'
import { shortcutLabel } from '../../lib/shortcutPref'
import {
  IconAccount,
  IconBook,
  IconItem,
  IconKnowledge,
  IconPage,
  IconProgress,
  IconProject,
  IconTopic,
} from '../common/KindIcons'

const MAX_ROWS = 50

const KINDS = {
  account: { label: 'Account', Icon: IconAccount },
  project: { label: 'Project', Icon: IconProject },
  topic: { label: 'Topic', Icon: IconTopic },
  item: { label: 'Item', Icon: IconItem },
  knowledge: { label: 'Knowledge', Icon: IconKnowledge },
  note: { label: 'Notes', Icon: IconPage },
  'book-page': { label: 'Books', Icon: IconBook },
  'progress-report': { label: 'Progress', Icon: IconProgress },
}

/** Search every record by name and open one, from the keyboard. */
export function QuickSwitcher({ onClose }: { onClose: () => void }) {
  const { tree, open } = useApp()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const list = useRef<HTMLUListElement>(null)

  const all = useMemo(() => buildHits(tree), [tree])
  const results = useMemo(() => rankHits(all, query, MAX_ROWS), [all, query])

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, results])

  const choose = (hit: SwitcherHit) => {
    open(hit.selection)
    onClose()
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!['Escape', 'Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
    } else if (results.length === 0) {
      return
    } else if (e.key === 'Enter') {
      choose(results[active])
    } else {
      const step = e.key === 'ArrowDown' ? 1 : results.length - 1
      setActive((active + step) % results.length)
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
          autoFocus
          className="quick-switcher-input"
          type="search"
          placeholder={tr('Find account, project, topic, Item, note…')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          aria-autocomplete="list"
          aria-controls="quick-switcher-list"
          autoComplete="off"
          spellCheck={false}
        />
        <ul id="quick-switcher-list" className="quick-switcher-list" role="listbox" ref={list}>
          {results.length === 0 ? (
            <li className="quick-switcher-empty muted">{tr('No matches')}</li>
          ) : null}
          {results.map((hit, index) => {
            const { label, Icon } = KINDS[hit.kind]
            return (
              <li key={hit.id} role="option" aria-selected={index === active}>
                <button
                  type="button"
                  className={`quick-switcher-row${index === active ? ' active' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(hit)}
                >
                  <span className="quick-switcher-kind" title={tr(label)}>
                    <Icon className="quick-switcher-kind-icon" />
                    <span className="quick-switcher-kind-label">{tr(label)}</span>
                  </span>
                  <span className="quick-switcher-text">
                    <span className="quick-switcher-title">{hit.title}</span>
                    <span className="quick-switcher-sub muted small">{hit.subtitle}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="quick-switcher-hint muted small">
          {tr('↑↓ navigate · Enter open · Esc close · ')}
          {shortcutLabel('quickSwitcher')}
        </p>
      </div>
    </div>
  )
}
