import { useApp } from '../../app/AppContext'
import { bookPagesAbout, type BookPageLink } from '../../db/books'
import { tr } from '../../lib/i18n/tr'
import { IconBook } from '../common/KindIcons'

/** The pages of Books about a project or a Topic; nothing when there are none. */
export function BookLinks({ about }: { about: BookPageLink }) {
  const { open } = useApp()
  const pages = bookPagesAbout(about)
  if (pages.length === 0) return null
  return (
    <div className="book-links">
      <span>{tr('In Books:')}</span>
      {pages.map((page) => (
        <button
          key={page.id}
          type="button"
          className="knowledge-open"
          onClick={() => open({ kind: 'book-page', id: page.id })}
        >
          <IconBook className="kind-icon" />{page.title}
        </button>
      ))}
    </div>
  )
}
