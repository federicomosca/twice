import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { deleteBook, listBooks } from '../../db/books'
import type { Book } from '../../db/types'
import { plural } from '../../lib/i18n/plural'
import { tr } from '../../lib/i18n/tr'
import { Choice } from '../dialogs/Choice'
import { Dialog } from '../dialogs/Dialog'

type Props = {
  book: Book
  /** How many pages it has: at least one, or there is nothing to choose. */
  pages: number
  onClose: () => void
}

/** Deletes a Book, once it is clear where its pages go. */
export function DeleteBookDialog({ book, pages, onClose }: Props) {
  const { refresh, replace, flash } = useApp()
  const others = listBooks().filter(({ id }) => id !== book.id)
  /** Empty: the pages are deleted too. */
  const [moveTo, setMoveTo] = useState(others[0]?.id ?? '')

  const confirm = () => {
    deleteBook(book.id, moveTo || null)
    onClose()
    refresh()
    replace({ kind: 'books' })
    flash(tr('Book deleted'))
  }

  return (
    <Dialog
      alert
      title={tr('Delete Book “{0}”?', book.title)}
      message={
        moveTo
          ? tr('Its pages go to the end of the Book you choose.')
          : tr('Its pages are deleted with it: {0}.', plural(pages, 'page', 'pages'))
      }
      confirmLabel={moveTo ? tr('Delete') : tr('Delete Book and pages')}
      danger
      onSubmit={confirm}
      onClose={onClose}
    >
      {others.length > 0 ? (
        <Choice
          label={tr('Its pages')}
          value={moveTo}
          options={[
            ...others.map(({ id, title }) => ({ id, title: tr('Move to “{0}”', title) })),
            { id: '', title: tr('Delete them too') },
          ]}
          onChange={setMoveTo}
        />
      ) : null}
    </Dialog>
  )
}
