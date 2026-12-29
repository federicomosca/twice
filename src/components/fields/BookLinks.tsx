import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../../app/AppContext'
import { bookPagesAbout, listBooks, type BookPageLink } from '../../db/books'
import { tr } from '../../lib/i18n/tr'
import { IconBook, IconChevronDown } from '../common/KindIcons'

/** Where the menu hangs: from the side of the button that has room. */
type MenuPlace = { top: number; left?: number; right?: number }

/** The pages of Books about a project or a Topic, in a menu; nothing when there are none. */
export function BookLinks({ about }: { about: BookPageLink }) {
  const { open } = useApp()
  const button = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<MenuPlace | null>(null)

  useEffect(() => {
    if (!at) return
    const close = () => setAt(null)
    window.addEventListener('resize', close)
    return () => window.removeEventListener('resize', close)
  }, [at])

  const pages = bookPagesAbout(about)
  if (pages.length === 0) return null

  // Book by book, then the loose pages.
  const groups = [
    ...listBooks().map((book) => ({
      id: book.id,
      title: book.title,
      color: book.color as string | null,
      pages: pages.filter((page) => page.book_id === book.id),
    })),
    {
      id: '',
      title: tr('Loose pages'),
      color: null,
      pages: pages.filter((page) => page.book_id == null),
    },
  ].filter((group) => group.pages.length > 0)

  const toggle = () => {
    const box = button.current?.getBoundingClientRect()
    if (at || !box) return setAt(null)
    const top = box.bottom + 4
    setAt(
      box.left < window.innerWidth / 2
        ? { top, left: box.left }
        : { top, right: window.innerWidth - box.right },
    )
  }

  const close = () => {
    setAt(null)
    button.current?.focus()
  }

  return (
    <div className="book-links">
      <button
        ref={button}
        type="button"
        className="knowledge-open"
        aria-haspopup="menu"
        aria-expanded={at != null}
        onClick={toggle}
      >
        <IconBook className="kind-icon" />
        {tr('In Books')} ({pages.length})
        <IconChevronDown className="kind-icon" />
      </button>
      {at
        ? createPortal(
            <>
              <div className="vault-menu-backdrop" role="presentation" onClick={close} />
              <div
                className="vault-menu book-links-menu"
                role="menu"
                aria-label={tr('In Books')}
                style={at}
                onKeyDown={(e) => {
                  if (e.key !== 'Escape') return
                  e.stopPropagation()
                  close()
                }}
              >
                {groups.map((group, g) => (
                  <div key={group.id} role="group" aria-label={group.title}>
                    <div
                      className="book-links-book"
                      style={{ '--book-color': group.color ?? 'var(--muted)' } as CSSProperties}
                      aria-hidden
                    >
                      <IconBook className="kind-icon" />
                      <span>{group.title}</span>
                    </div>
                    {group.pages.map((page, i) => (
                      <button
                        key={page.id}
                        type="button"
                        role="menuitem"
                        autoFocus={g === 0 && i === 0}
                        onClick={() => {
                          setAt(null)
                          open({ kind: 'book-page', id: page.id })
                        }}
                      >
                        <span className="vault-menu-name">{page.title}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  )
}
