import type { CSSProperties } from 'react'
import { useApp } from '../../app/AppContext'
import { bookPagesAbout, listBooks } from '../../db/books'
import { tr } from '../../lib/i18n/tr'
import { IconBook, IconChevronDown } from '../common/KindIcons'
import { PopupMenu } from '../common/PopupMenu'

/** The pages of Books about a project or a Topic, or kept from an Item, in a menu; nothing when there are none. */
export function BookLinks({ about }: { about: Parameters<typeof bookPagesAbout>[0] }) {
  const { open } = useApp()
  const pages = bookPagesAbout(about)
  if (pages.length === 0) return null

  // Book by book, then the loose pages.
  const groups = [...listBooks(), { id: null, title: tr('Loose pages'), color: 'var(--muted)' }]
    .map((book) => ({ ...book, pages: pages.filter((page) => page.book_id === book.id) }))
    .filter((group) => group.pages.length > 0)

  return (
    <div className="book-links">
      <PopupMenu
        label={tr('In Books')}
        buttonClass="knowledge-open"
        button={
          <>
            <IconBook className="kind-icon" />
            {tr('In Books')} ({pages.length})
            <IconChevronDown className="kind-icon" />
          </>
        }
        menuClass="book-links-menu"
      >
        {groups.map((group) => (
          <div key={group.id} role="group" aria-label={group.title}>
            <div
              className="book-links-book"
              style={{ '--book-color': group.color } as CSSProperties}
              aria-hidden
            >
              <IconBook className="kind-icon" />
              <span>{group.title}</span>
            </div>
            {group.pages.map((page) => (
              <button
                key={page.id}
                type="button"
                role="menuitem"
                onClick={() => open({ kind: 'book-page', id: page.id })}
              >
                <span className="popup-menu-name one-line">{page.title}</span>
              </button>
            ))}
          </div>
        ))}
      </PopupMenu>
    </div>
  )
}
